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

// Migration 017 removes Discogs data written before epic 08; these tests seed
// that data in the shape the app stored it, then check the routes.
const albumId = '00000000-0000-4000-8000-0000000000a1';
const otherAlbumId = '00000000-0000-4000-8000-0000000000a2';
const musicBrainzReleaseId = '00000000-0000-4000-8000-0000000000b1';
const editionReleaseId = '00000000-0000-4000-8000-0000000000b2';
const legacyReleaseId = '00000000-0000-4000-8000-0000000000c1';
const otherLegacyReleaseId = '00000000-0000-4000-8000-0000000000c2';
const namedEditionId = '00000000-0000-4000-8000-0000000000d1';
const deluxeEditionId = '00000000-0000-4000-8000-0000000000e1';
const tourEditionId = '00000000-0000-4000-8000-0000000000e2';
const lastMigrationBeforeCleanup = '016-cache-artist-images';
const context = (id: string) => ({ params: Promise.resolve({ id }) });

type Row = Record<string, unknown>;
type Insert = (table: string, row: Row) => Promise<void>;
type SelectionEdition = {
    name: string | null;
    libraryFormats: string[] | null;
    libraryCopyCount: number;
    wishlistFormats: string[] | null;
    wishlistCount: number;
};
type Release = {
    id: string;
    title: string;
    date: string | null;
    country: string | null;
    formats: string[];
    uncertain: boolean;
    metadataValues: Row;
    sourceIds: Row;
};
type ListEntry = {
    id: string;
    editionName?: string;
    formats: string[];
    dateAdded: string | null;
};

async function json(response: Response | Promise<Response>) {
    const resolved = await response;
    assert.equal(resolved.status, 200, await resolved.clone().text());
    return resolved.json();
}

/** Seeds a database at migration 016, then applies every later migration. */
async function withLegacyDatabase(
    seed: (insert: Insert) => Promise<void>,
    check: () => Promise<void>,
) {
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
        await seed(async (table, row) => {
            const columns = Object.keys(row);
            await orm.em
                .getConnection()
                .execute(
                    `insert into ${table} (${columns.join(', ')}) values (${columns.map(() => '?').join(', ')})`,
                    Object.values(row),
                );
        });
        await orm.migrator.up();
        await check();
    } finally {
        await orm.close();
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        rmSync(directory, { recursive: true, force: true });
    }
}

const album = (row: Row = {}): Row => ({
    id: albumId,
    title: 'Album',
    artist: 'Artist',
    credits: '[]',
    source_ids: JSON.stringify({ musicbrainz: row.id ?? albumId }),
    ...row,
});
const discogsRelease = (id: string, row: Row = {}): Row => ({
    id,
    album_id: albumId,
    title: 'Discogs Release',
    formats: '[]',
    source_ids: JSON.stringify({ discogs: id.slice(-3) }),
    ...row,
});
const copy = (id: string, releaseId: string | null, row: Row = {}): Row => ({
    id,
    album_id: albumId,
    release_id: releaseId,
    date_added: '2020-01-01T00:00:00.000Z',
    ...row,
});
const wish = (
    id: string,
    releaseId: string | null,
    formats: string[],
    row: Row = {},
): Row => ({
    id,
    album_id: albumId,
    release_id: releaseId,
    formats: JSON.stringify(formats),
    date_added: '2020-01-02T00:00:00.000Z',
    ...row,
});
const edition = (id: string, name: string | null): Row => ({
    id,
    album_id: albumId,
    name,
    normalized_name: name?.toLowerCase() ?? '',
    is_standard: name === null ? 1 : 0,
});
const namedEdition = (row: Row = {}): Row => ({
    id: namedEditionId,
    album_id: albumId,
    name: 'Deluxe Edition',
    normalized_name: 'deluxe edition',
    ...row,
});

async function releases(): Promise<Release[]> {
    const body = await json(
        getReleases(
            new Request(`http://localhost/api/albums/${albumId}/releases`),
            context(albumId),
        ),
    );
    return body.releases;
}

async function selections() {
    return json(
        getSelections(
            new Request(`http://localhost/api/albums/${albumId}/selections`),
            context(albumId),
        ),
    );
}

async function selectionEditions(): Promise<
    Map<string | null, SelectionEdition>
> {
    const body = await selections();
    return new Map(
        body.editions.map((item: SelectionEdition) => [item.name, item]),
    );
}

async function albumDetail() {
    return json(
        getEditions(
            new Request(`http://localhost/api/albums/${albumId}/editions`),
            context(albumId),
        ),
    );
}

function listed(entries: ListEntry[]) {
    return entries.map((entry) => [
        entry.id,
        entry.editionName,
        entry.formats,
        entry.dateAdded,
    ]);
}

test('a Copy of a Discogs-only Release keeps the Standard edition and the stored Format', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert('saved_albums', album());
            await insert(
                'catalog_releases',
                discogsRelease(legacyReleaseId, {
                    metadata_values: JSON.stringify({
                        formats: { discogs: ['vinyl'] },
                    }),
                }),
            );
            await insert('copies', copy('copy-legacy', legacyReleaseId));
        },
        async () => {
            assert.deepEqual(await releases(), []);
            const standard = (await selectionEditions()).get(null);
            assert.deepEqual(standard?.libraryFormats, ['vinyl']);
            assert.equal(standard?.libraryCopyCount, 1);
            assert.deepEqual(listed(await json(getLibrary())), [
                [albumId, undefined, ['vinyl'], '2020-01-01T00:00:00.000Z'],
            ]);
        },
    );
});

test('a Copy of a Discogs-only Release with no Format evidence is removed', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert('saved_albums', album({ id: otherAlbumId }));
            await insert(
                'catalog_releases',
                discogsRelease(otherLegacyReleaseId, {
                    album_id: otherAlbumId,
                }),
            );
            await insert(
                'copies',
                copy('copy-unknown', otherLegacyReleaseId, {
                    album_id: otherAlbumId,
                }),
            );
        },
        async () => {
            assert.deepEqual(await json(getLibrary()), []);
        },
    );
});

test('a wish of a Discogs-only Release keeps the Release’s named Edition', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert('saved_albums', album());
            await insert('named_editions', namedEdition());
            await insert(
                'catalog_releases',
                discogsRelease(legacyReleaseId, {
                    edition_id: namedEditionId,
                }),
            );
            await insert(
                'wishlist_selections',
                wish('wish-legacy', legacyReleaseId, []),
            );
        },
        async () => {
            const editions = await selectionEditions();
            assert.deepEqual(
                editions.get('Deluxe Edition')?.wishlistFormats,
                [],
            );
            assert.equal(editions.has(null), false);
            assert.deepEqual(listed(await json(getWishlist())), [
                [albumId, 'Deluxe Edition', [], '2020-01-02T00:00:00.000Z'],
            ]);
        },
    );
});

test('Copies and wishes that already had an Edition keep it, and existing Edition rows are reused', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert('saved_albums', album());
            await insert('named_editions', namedEdition());
            await insert(
                'editions',
                edition(deluxeEditionId, 'Deluxe Edition'),
            );
            await insert('editions', edition(tourEditionId, 'Tour Edition'));
            await insert(
                'catalog_releases',
                discogsRelease(legacyReleaseId, {
                    edition_id: namedEditionId,
                    formats: '["cd"]',
                }),
            );
            await insert('copies', copy('copy-release', legacyReleaseId));
            await insert(
                'copies',
                copy('copy-own', legacyReleaseId, {
                    edition_id: tourEditionId,
                }),
            );
            await insert(
                'wishlist_selections',
                wish('wish-own', legacyReleaseId, [], {
                    edition_id: tourEditionId,
                }),
            );
        },
        async () => {
            const editions = await selectionEditions();
            assert.deepEqual(
                [...editions.keys()],
                ['Deluxe Edition', 'Tour Edition'],
            );
            assert.deepEqual(editions.get('Deluxe Edition')?.libraryFormats, [
                'cd',
            ]);
            assert.equal(editions.get('Deluxe Edition')?.wishlistFormats, null);
            assert.deepEqual(editions.get('Tour Edition')?.libraryFormats, [
                'cd',
            ]);
            assert.deepEqual(editions.get('Tour Edition')?.wishlistFormats, []);
        },
    );
});

test('a wish of a Discogs-only Release merges into its Edition’s wish with the union of Formats', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert('saved_albums', album());
            await insert('editions', edition(deluxeEditionId, null));
            await insert('catalog_releases', discogsRelease(legacyReleaseId));
            await insert(
                'catalog_releases',
                discogsRelease(otherLegacyReleaseId),
            );
            await insert(
                'wishlist_selections',
                wish('wish-edition', null, ['cd'], {
                    edition_id: deluxeEditionId,
                }),
            );
            await insert(
                'wishlist_selections',
                wish('wish-legacy-1', legacyReleaseId, ['vinyl']),
            );
            await insert(
                'wishlist_selections',
                wish('wish-legacy-2', otherLegacyReleaseId, ['cassette', 'cd']),
            );
        },
        async () => {
            const standard = (await selectionEditions()).get(null);
            assert.deepEqual(standard?.wishlistFormats, [
                'cd',
                'vinyl',
                'cassette',
            ]);
            assert.equal(standard?.wishlistCount, 1);
            assert.equal((await json(getWishlist())).length, 1);
        },
    );
});

test('several wishes of Discogs-only Releases on one Edition merge into one, and any Format covers the rest', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert('saved_albums', album());
            await insert('catalog_releases', discogsRelease(legacyReleaseId));
            await insert(
                'catalog_releases',
                discogsRelease(otherLegacyReleaseId),
            );
            await insert(
                'wishlist_selections',
                wish('wish-legacy-1', legacyReleaseId, ['vinyl']),
            );
            await insert(
                'wishlist_selections',
                wish('wish-legacy-2', otherLegacyReleaseId, []),
            );
        },
        async () => {
            const standard = (await selectionEditions()).get(null);
            assert.deepEqual(standard?.wishlistFormats, []);
            assert.equal(standard?.wishlistCount, 1);
        },
    );
});

test('stored Discogs IDs and values are removed and collector corrections stay', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert(
                'saved_albums',
                album({
                    metadata_values: JSON.stringify({
                        title: { musicbrainz: 'Album', discogs: 'Album' },
                    }),
                    source_ids: JSON.stringify({
                        musicbrainz: albumId,
                        discogs: '900',
                    }),
                }),
            );
            await insert(
                'catalog_releases',
                discogsRelease(musicBrainzReleaseId, {
                    title: 'Album',
                    formats: '["cd"]',
                    uncertain: 0,
                    metadata_values: JSON.stringify({
                        title: { musicbrainz: 'Album', discogs: 'Album' },
                        formats: { musicbrainz: ['cd'] },
                        formatDescriptions: {
                            discogs: ['CD, Album, Deluxe Edition'],
                        },
                        notes: { user: 'Signed' },
                    }),
                    source_ids: JSON.stringify({
                        musicbrainz: musicBrainzReleaseId,
                        discogs: '901',
                    }),
                }),
            );
            await insert('copies', copy('copy-mb', musicBrainzReleaseId));
        },
        async () => {
            const [release, ...others] = await releases();
            assert.deepEqual(others, []);
            assert.deepEqual(release?.sourceIds, {
                musicbrainz: musicBrainzReleaseId,
            });
            assert.deepEqual(release?.metadataValues, {
                title: { musicbrainz: 'Album' },
                formats: { musicbrainz: ['cd'] },
                notes: { user: 'Signed' },
            });
            assert.deepEqual((await selections()).libraryReleaseIds, [
                musicBrainzReleaseId,
            ]);
            const detail = await albumDetail();
            assert.deepEqual(detail.album.sourceIds, { musicbrainz: albumId });
            assert.deepEqual(detail.album.metadataValues, {
                title: { musicbrainz: 'Album' },
            });
        },
    );
});

test('a stored Discogs value or ID that is JSON null is removed too', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert(
                'saved_albums',
                album({
                    metadata_values: JSON.stringify({
                        title: { musicbrainz: 'Album', discogs: null },
                        year: { discogs: null },
                    }),
                    source_ids: JSON.stringify({
                        musicbrainz: albumId,
                        discogs: null,
                    }),
                }),
            );
        },
        async () => {
            const detail = await albumDetail();
            assert.deepEqual(detail.album.sourceIds, { musicbrainz: albumId });
            assert.deepEqual(detail.album.metadataValues, {
                title: { musicbrainz: 'Album' },
            });
        },
    );
});

test('reconciliation entries are removed and displayed values that came from Discogs are recomputed', async () => {
    await withLegacyDatabase(
        async (insert) => {
            await insert(
                'saved_albums',
                album({
                    title: 'Album*',
                    year: '1999',
                    catalog_formats: '["cd","vinyl"]',
                    metadata_values: JSON.stringify({
                        title: { musicbrainz: 'Album', discogs: 'Album*' },
                        year: { discogs: '1999' },
                        artist: { user: 'The Artist' },
                    }),
                }),
            );
            await insert(
                'named_editions',
                namedEdition({ catalog_formats: '["vinyl"]' }),
            );
            // Reconciliation merged the Discogs Release into this one.
            await insert(
                'catalog_releases',
                discogsRelease(musicBrainzReleaseId, {
                    title: 'Album*',
                    status: 'Official',
                    date: '1999',
                    country: 'DE',
                    formats: '["cd","vinyl"]',
                    standard: 1,
                    uncertain: 1,
                    metadata_values: JSON.stringify({
                        title: { musicbrainz: 'Album', discogs: 'Album*' },
                        status: { musicbrainz: 'Official' },
                        date: { discogs: '1999' },
                        country: { user: 'GB', discogs: 'DE' },
                        formats: { musicbrainz: ['cd'], discogs: ['vinyl'] },
                        reconciliation: {
                            'locally-inferred': {
                                state: 'confirmed',
                                reason: 'explicit',
                                leftId: musicBrainzReleaseId,
                                rightId: '901',
                            },
                        },
                    }),
                    source_ids: JSON.stringify({
                        musicbrainz: musicBrainzReleaseId,
                        discogs: '901',
                    }),
                }),
            );
            await insert(
                'catalog_releases',
                discogsRelease(editionReleaseId, {
                    title: 'Album (Deluxe)',
                    status: 'Promotion',
                    formats: '["vinyl"]',
                    edition_id: namedEditionId,
                    uncertain: 1,
                    metadata_values: JSON.stringify({
                        title: { musicbrainz: 'Album (Deluxe)' },
                        status: { musicbrainz: 'Promotion' },
                        formats: { discogs: ['vinyl'] },
                        reconciliation: {
                            'locally-inferred': {
                                state: 'conflict',
                                reason: 'Conflicting source identities require resolution',
                            },
                        },
                    }),
                    source_ids: JSON.stringify({
                        musicbrainz: editionReleaseId,
                    }),
                }),
            );
        },
        async () => {
            const stored = new Map(
                (await releases()).map((release) => [release.id, release]),
            );
            const standard = stored.get(musicBrainzReleaseId);
            assert.equal(standard?.title, 'Album');
            assert.equal(standard?.date, null);
            assert.equal(standard?.country, 'GB');
            assert.deepEqual(standard?.formats, ['cd']);
            assert.equal(standard?.uncertain, false);
            assert.deepEqual(standard?.metadataValues, {
                title: { musicbrainz: 'Album' },
                status: { musicbrainz: 'Official' },
                country: { user: 'GB' },
                formats: { musicbrainz: ['cd'] },
            });
            const deluxe = stored.get(editionReleaseId);
            assert.deepEqual(deluxe?.formats, []);
            assert.equal(deluxe?.uncertain, true);
            assert.deepEqual(deluxe?.metadataValues, {
                title: { musicbrainz: 'Album (Deluxe)' },
                status: { musicbrainz: 'Promotion' },
            });

            const detail = await albumDetail();
            assert.equal(detail.album.title, 'Album');
            // Artist had no Discogs value, so its column is left alone.
            assert.equal(detail.album.artist, 'Artist');
            assert.equal(detail.album.year, null);
            assert.deepEqual(detail.album.catalogFormats, ['cd']);
            assert.deepEqual(
                detail.editions.map(
                    (item: { catalogFormats: string[] }) => item.catalogFormats,
                ),
                [[]],
            );
        },
    );
});
