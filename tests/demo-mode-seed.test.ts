import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';
import {
    previewAlbums,
    previewReleases,
    previewWishlistAlbums,
} from '../src/demo-mode/fixtures.ts';
import { seedDemoDatabase } from '../src/demo-mode/seed.ts';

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
            previewAlbums.length + previewWishlistAlbums.length,
        );
        assert.equal(Number(libraryAlbums[0]?.count), previewAlbums.length);
        assert.equal(
            Number(wishlistAlbums[0]?.count),
            previewWishlistAlbums.length,
        );
        assert.equal(Number(copies[0]?.count), previewAlbums.length);
        assert.equal(Number(constrainedCopies[0]?.count), 0);
        assert.ok(Number(releaseBackedCopies[0]?.count) > 0);
        assert.ok(Number(formatBackedCopies[0]?.count) > 0);
        assert.equal(Number(catalogReleases[0]?.count), previewReleases.length);
        assert.equal(Number(cachedArtwork[0]?.count), 0);
    } finally {
        await orm?.close();
        rmSync(directory, { recursive: true, force: true });
    }
});
