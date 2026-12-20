import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as getEditions } from '@/app/api/albums/[id]/editions/route';
import { GET as getReleases } from '@/app/api/albums/[id]/releases/route';
import { GET as getSelections } from '@/app/api/albums/[id]/selections/route';
import { GET as getLibrary } from '@/app/api/library/route';
import { GET as getWishlist } from '@/app/api/wishlist/route';
import { createDatabaseConfig } from '@/db/config';

const albumId = '00000000-0000-4000-8000-0000000000a1';
const unresolvableAlbumId = '00000000-0000-4000-8000-0000000000a2';
const musicBrainzReleaseId = '00000000-0000-4000-8000-0000000000b1';
const copiedLegacyReleaseId = '00000000-0000-4000-8000-0000000000c1';
const wishedLegacyReleaseId = '00000000-0000-4000-8000-0000000000c2';
const unresolvableLegacyReleaseId = '00000000-0000-4000-8000-0000000000c3';
const namedEditionId = '00000000-0000-4000-8000-0000000000d1';
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const lastMigrationBeforeCleanup = '016-cache-artist-images';
// The source key that Discogs saves and refreshes wrote before epic 08.
const legacySource = 'discogs';

function legacySourceIds(id: string) {
    return JSON.stringify({ [legacySource]: id });
}

async function json(response: Response | Promise<Response>) {
    const resolved = await response;
    assert.equal(resolved.status, 200, await resolved.clone().text());
    return resolved.json();
}

test('Copies and wishes of Discogs-only Releases keep their Edition and Format, and only MusicBrainz data remains', async () => {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'musicbrainz-only-'),
    );
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up({ to: lastMigrationBeforeCleanup });
        const sql = (query: string, values: unknown[] = []) =>
            orm.em.getConnection().execute(query, values);
        await sql(
            'insert into saved_albums (id, title, artist, credits, metadata_values, source_ids) values (?, ?, ?, ?, ?, ?)',
            [
                albumId,
                'Album',
                'Artist',
                '[]',
                JSON.stringify({
                    title: { musicbrainz: 'Album', [legacySource]: 'Album*' },
                    year: { [legacySource]: '1999' },
                }),
                JSON.stringify({
                    musicbrainz: albumId,
                    [legacySource]: '900',
                }),
            ],
        );
        await sql(
            'insert into saved_albums (id, title, artist, credits, source_ids) values (?, ?, ?, ?, ?)',
            [
                unresolvableAlbumId,
                'Other album',
                'Artist',
                '[]',
                JSON.stringify({ musicbrainz: unresolvableAlbumId }),
            ],
        );
        await sql(
            'insert into named_editions (id, album_id, name, normalized_name) values (?, ?, ?, ?)',
            [namedEditionId, albumId, 'Deluxe Edition', 'deluxe edition'],
        );
        await sql(
            'insert into catalog_releases (id, album_id, title, formats, uncertain, metadata_values, source_ids) values (?, ?, ?, ?, ?, ?, ?)',
            [
                musicBrainzReleaseId,
                albumId,
                'Album',
                '["cd"]',
                0,
                JSON.stringify({
                    title: { musicbrainz: 'Album', [legacySource]: 'Album*' },
                    formats: { musicbrainz: ['cd'] },
                    formatDescriptions: {
                        [legacySource]: ['CD, Album, Deluxe Edition'],
                    },
                    notes: { user: 'Signed' },
                }),
                JSON.stringify({
                    musicbrainz: musicBrainzReleaseId,
                    [legacySource]: '901',
                }),
            ],
        );
        await sql(
            'insert into catalog_releases (id, album_id, title, formats, metadata_values, source_ids) values (?, ?, ?, ?, ?, ?)',
            [
                copiedLegacyReleaseId,
                albumId,
                'Discogs Release',
                '[]',
                JSON.stringify({ formats: { [legacySource]: ['vinyl'] } }),
                legacySourceIds('902'),
            ],
        );
        await sql(
            'insert into catalog_releases (id, album_id, title, formats, edition_id, source_ids) values (?, ?, ?, ?, ?, ?)',
            [
                wishedLegacyReleaseId,
                albumId,
                'Discogs Release',
                '[]',
                namedEditionId,
                legacySourceIds('903'),
            ],
        );
        await sql(
            'insert into catalog_releases (id, album_id, title, formats, source_ids) values (?, ?, ?, ?, ?)',
            [
                unresolvableLegacyReleaseId,
                unresolvableAlbumId,
                'Discogs Release',
                '[]',
                legacySourceIds('904'),
            ],
        );
        for (const [id, album, release] of [
            ['copy-mb', albumId, musicBrainzReleaseId],
            ['copy-legacy', albumId, copiedLegacyReleaseId],
            [
                'copy-unresolvable',
                unresolvableAlbumId,
                unresolvableLegacyReleaseId,
            ],
        ])
            await sql(
                'insert into copies (id, album_id, release_id, date_added) values (?, ?, ?, ?)',
                [id, album, release, '2020-01-01T00:00:00.000Z'],
            );
        await sql(
            'insert into wishlist_selections (id, album_id, release_id, formats, date_added) values (?, ?, ?, ?, ?)',
            [
                'wish-legacy',
                albumId,
                wishedLegacyReleaseId,
                '[]',
                '2020-01-02T00:00:00.000Z',
            ],
        );

        await orm.migrator.up();

        const releases = await json(
            getReleases(
                new Request(`http://localhost/api/albums/${albumId}/releases`),
                context(albumId),
            ),
        );
        assert.deepEqual(
            releases.releases.map((release: { id: string }) => release.id),
            [musicBrainzReleaseId],
        );
        const [release] = releases.releases;
        assert.deepEqual(release.sourceIds, {
            musicbrainz: musicBrainzReleaseId,
        });
        assert.deepEqual(release.metadataValues, {
            title: { musicbrainz: 'Album' },
            formats: { musicbrainz: ['cd'] },
            notes: { user: 'Signed' },
        });
        assert.deepEqual(release.formatDescriptions, []);

        const selections = await json(
            getSelections(
                new Request(
                    `http://localhost/api/albums/${albumId}/selections`,
                ),
                context(albumId),
            ),
        );
        assert.deepEqual(selections.libraryReleaseIds, [musicBrainzReleaseId]);
        assert.deepEqual(selections.wishlistReleaseIds, []);
        const editions = new Map<
            string | null,
            {
                libraryFormats: string[] | null;
                libraryCopyCount: number;
                wishlistFormats: string[] | null;
            }
        >(
            selections.editions.map(
                (edition: {
                    name: string | null;
                    libraryFormats: string[] | null;
                    libraryCopyCount: number;
                    wishlistFormats: string[] | null;
                }) => [edition.name, edition],
            ),
        );
        assert.deepEqual(editions.get(null)?.libraryFormats, ['vinyl']);
        assert.equal(editions.get(null)?.libraryCopyCount, 1);
        assert.equal(editions.get(null)?.wishlistFormats, null);
        assert.deepEqual(editions.get('Deluxe Edition')?.wishlistFormats, []);
        assert.equal(editions.get('Deluxe Edition')?.libraryFormats, null);

        const library = await json(getLibrary());
        assert.deepEqual(
            library
                .filter((entry: { id: string }) => entry.id === albumId)
                .map(
                    (entry: {
                        editionName?: string;
                        formats: string[];
                        dateAdded: string | null;
                    }) => [entry.editionName, entry.formats, entry.dateAdded],
                )
                .sort(
                    (a: [unknown, string[]], b: [unknown, string[]]) =>
                        a[1].length - b[1].length,
                ),
            [
                [undefined, [], '2020-01-01T00:00:00.000Z'],
                [undefined, ['vinyl'], '2020-01-01T00:00:00.000Z'],
            ],
        );
        assert.equal(
            library.some(
                (entry: { id: string }) => entry.id === unresolvableAlbumId,
            ),
            false,
        );
        const wishlist = await json(getWishlist());
        assert.deepEqual(
            wishlist.map(
                (entry: {
                    id: string;
                    editionName?: string;
                    formats: string[];
                    dateAdded: string | null;
                }) => [
                    entry.id,
                    entry.editionName,
                    entry.formats,
                    entry.dateAdded,
                ],
            ),
            [[albumId, 'Deluxe Edition', [], '2020-01-02T00:00:00.000Z']],
        );

        const detail = await json(
            getEditions(
                new Request(`http://localhost/api/albums/${albumId}/editions`),
                context(albumId),
            ),
        );
        assert.deepEqual(detail.album.sourceIds, { musicbrainz: albumId });
        assert.deepEqual(detail.album.metadataValues, {
            title: { musicbrainz: 'Album' },
        });
    } finally {
        await orm.close();
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        rmSync(directory, { recursive: true, force: true });
    }
});
