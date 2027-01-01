import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import {
    albumWishAlbum,
    everyLevelWishes,
    previewAlbums,
    previewReleases,
    previewWishlistAlbums,
} from '@/demo-mode/fixtures';
import { seedDemoDatabase } from '@/demo-mode/seed';

test('demo seed creates constrained copies and isolated fixture counts', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-demo-seed-'));
    const configDirectory = join(directory, 'config');
    let orm: MikroORM | null = null;
    try {
        await seedDemoDatabase(configDirectory);
        const config = createDatabaseConfig(configDirectory);
        orm = await MikroORM.init({
            ...config,
            migrations: { ...config.migrations, snapshot: false },
        });
        const connection = orm.em.getConnection();
        const savedAlbums = await connection.execute(
            'select count(*) as count from saved_albums',
        );
        const libraryAlbums = await connection.execute(
            'select count(distinct album_id) as count from copies',
        );
        const wishlistAlbums = await connection.execute(
            'select count(distinct album_id) as count from wishlist_selections',
        );
        const copies = await connection.execute(
            'select count(*) as count from copies',
        );
        const constrainedCopies = await connection.execute(
            'select count(*) as count from copies where release_id is null and format is null',
        );
        const releaseBackedCopies = await connection.execute(
            'select count(*) as count from copies where release_id is not null',
        );
        const formatBackedCopies = await connection.execute(
            'select count(*) as count from copies where format is not null',
        );
        const catalogReleases = await connection.execute(
            'select count(*) as count from catalog_releases',
        );
        const cachedArtwork = await connection.execute(
            'select count(*) as count from cached_artwork',
        );

        assert.equal(
            Number(savedAlbums[0]?.count),
            // And the Albums that the unlisted Releases moved to.
            previewAlbums.length + previewWishlistAlbums.length + 2,
        );
        assert.equal(Number(libraryAlbums[0]?.count), previewAlbums.length);
        assert.equal(
            Number(wishlistAlbums[0]?.count),
            previewWishlistAlbums.length,
        );
        // One Album has only an Album wish, and one has wishes at every level.
        const wishes = await connection.execute<
            { album_id: string; levels: string }[]
        >(
            `select album_id, group_concat(level) as levels from (
                select distinct album_id, case when edition_id is null then 'Album' when release_id is null then 'Edition' else 'Release' end as level
                from wishlist_selections where album_id in (?, ?) order by level
            ) group by album_id`,
            [albumWishAlbum.id, everyLevelWishes.albumId],
        );
        assert.deepEqual(
            new Map(wishes.map((row) => [row.album_id, row.levels])),
            new Map([
                [albumWishAlbum.id, 'Album'],
                [everyLevelWishes.albumId, 'Album,Edition,Release'],
            ]),
        );
        assert.equal(Number(copies[0]?.count), previewAlbums.length);
        assert.equal(Number(constrainedCopies[0]?.count), 0);
        assert.ok(Number(releaseBackedCopies[0]?.count) > 0);
        assert.ok(Number(formatBackedCopies[0]?.count) > 0);
        assert.equal(
            Number(catalogReleases[0]?.count),
            previewReleases.length + 2,
        );
        assert.equal(Number(cachedArtwork[0]?.count), 0);
    } finally {
        await orm?.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('demo collection names only MusicBrainz Albums and Releases', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-demo-sources-'));
    const configDirectory = join(directory, 'config');
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    try {
        await seedDemoDatabase(configDirectory);
        process.env.DISCFOLIO_CONFIG_DIR = configDirectory;
        const { GET: getEditions } =
            await import('@/app/api/albums/[id]/editions/route');
        const { GET: getReleases } =
            await import('@/app/api/albums/[id]/releases/route');
        for (const album of [...previewAlbums, ...previewWishlistAlbums]) {
            const response = await getEditions(
                new Request(`http://localhost/api/albums/${album.id}/editions`),
                { params: Promise.resolve({ id: album.id }) },
            );
            assert.equal(response.status, 200);
            const detail: { album: { sourceIds?: unknown } } =
                await response.json();
            assert.deepEqual(detail.album.sourceIds, { musicbrainz: album.id });
        }
        const releaseIds: string[] = [];
        for (const album of [...previewAlbums, ...previewWishlistAlbums]) {
            const response = await getReleases(
                new Request(`http://localhost/api/albums/${album.id}/releases`),
                { params: Promise.resolve({ id: album.id }) },
            );
            assert.equal(response.status, 200);
            const page: {
                releases: { id: string; sourceIds?: unknown }[];
            } = await response.json();
            for (const release of page.releases) {
                assert.deepEqual(release.sourceIds, {
                    musicbrainz: release.id,
                });
                releaseIds.push(release.id);
            }
        }
        assert.deepEqual(
            releaseIds.sort(),
            previewReleases.map((release) => release.id).sort(),
        );
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        rmSync(directory, { recursive: true, force: true });
    }
});
