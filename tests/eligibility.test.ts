import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';
import { Migration001CreateLibrary } from '../migrations/001-create-library.ts';
import { Migration002CreateWishlist } from '../migrations/002-create-wishlist.ts';
import { Migration003CreateNamedEditions } from '../migrations/003-create-named-editions.ts';
import { Migration004AddFormatEvidence } from '../migrations/004-add-format-evidence.ts';
import { Migration005CatalogReleases } from '../migrations/005-catalog-releases.ts';
import { Migration006CacheArtwork } from '../migrations/006-cache-artwork.ts';
import { Migration007SaveAlbumEligibility } from '../migrations/007-save-album-eligibility.ts';
import { Migration008BindRefreshProgress } from '../migrations/008-bind-refresh-progress.ts';
import { Migration009CreateEditionCollectionModel } from '../migrations/009-create-edition-collection-model.ts';
import { Migration010ReleaseDiscoveryFreshness } from '../migrations/010-release-discovery-freshness.ts';
import { Migration011PersistArtworkIndependently } from '../migrations/011-persist-artwork-independently.ts';
import { Migration012PreserveMetadataProvenance } from '../migrations/012-preserve-metadata-provenance.ts';
import { Migration013CollectionEntryDates } from '../migrations/013-collection-entry-dates.ts';
import { Migration014ReleaseDetailMetadata } from '../migrations/014-release-detail-metadata.ts';
import { Migration015CacheCatalogSearchPages } from '../migrations/015-cache-catalog-search-pages.ts';

const artist = '00000000-0000-0000-0000-000000000090';
const album = '00000000-0000-0000-0000-000000000002';

test('upgraded saved albums retain only confirmed eligibility evidence', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-eligibility-'));
    const oldDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const oldCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const oldArtwork = process.env.DISCFOLIO_ARTWORK_URL;
    let status: string | null = 'Pseudo-Release';
    let incomplete = false;
    let failLaterPage = true;
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        response.setHeader('Content-Type', 'application/json');
        if (url.pathname === `/release-group/${album}`) {
            response.end(
                JSON.stringify({
                    id: album,
                    title: 'Saved album',
                    'primary-type': 'Album',
                    'artist-credit': [
                        { artist: { id: artist, name: 'Artist' } },
                    ],
                }),
            );
        } else if (url.pathname === '/release-group') {
            response.end(
                JSON.stringify({
                    'release-group-count': 1,
                    'release-groups': [
                        {
                            id: album,
                            title: 'Saved album',
                            'primary-type': 'Album',
                            'artist-credit': [
                                { artist: { id: artist, name: 'Artist' } },
                            ],
                        },
                    ],
                }),
            );
        } else if (url.searchParams.has('query')) {
            response.end(
                JSON.stringify({
                    count: 1,
                    releases: [
                        {
                            id: '00000000-0000-4000-8000-000000000003',
                            title: 'Saved album',
                            status: 'Official',
                            media: [{ format: 'CD' }],
                        },
                    ],
                }),
            );
        } else if (
            incomplete &&
            failLaterPage &&
            url.searchParams.get('offset') === '1'
        ) {
            response.writeHead(500).end('{}');
        } else {
            response.end(
                JSON.stringify({
                    'release-count': incomplete ? 2 : 1,
                    releases: [{ status }],
                }),
            );
        }
    });
    try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        process.env.DISCFOLIO_CONFIG_DIR = directory;
        process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
        process.env.DISCFOLIO_ARTWORK_URL = `http://127.0.0.1:${address.port}/`;
        const orm = await MikroORM.init({
            ...createDatabaseConfig(directory),
            migrations: {
                snapshot: false,
                migrationsList: [
                    {
                        name: '001-create-library',
                        class: Migration001CreateLibrary,
                    },
                    {
                        name: '002-create-wishlist',
                        class: Migration002CreateWishlist,
                    },
                    {
                        name: '003-create-named-editions',
                        class: Migration003CreateNamedEditions,
                    },
                    {
                        name: '004-add-format-evidence',
                        class: Migration004AddFormatEvidence,
                    },
                    {
                        name: '005-catalog-releases',
                        class: Migration005CatalogReleases,
                    },
                    {
                        name: '006-cache-artwork',
                        class: Migration006CacheArtwork,
                    },
                    {
                        name: '007-save-album-eligibility',
                        class: Migration007SaveAlbumEligibility,
                    },
                    {
                        name: '008-bind-refresh-progress',
                        class: Migration008BindRefreshProgress,
                    },
                    {
                        name: '009-create-edition-collection-model',
                        class: Migration009CreateEditionCollectionModel,
                    },
                    {
                        name: '010-release-discovery-freshness',
                        class: Migration010ReleaseDiscoveryFreshness,
                    },
                    {
                        name: '011-persist-artwork-independently',
                        class: Migration011PersistArtworkIndependently,
                    },
                    {
                        name: '012-preserve-metadata-provenance',
                        class: Migration012PreserveMetadataProvenance,
                    },
                    {
                        name: '013-collection-entry-dates',
                        class: Migration013CollectionEntryDates,
                    },
                    {
                        name: '014-release-detail-metadata',
                        class: Migration014ReleaseDetailMetadata,
                    },
                    {
                        name: '015-cache-catalog-search-pages',
                        class: Migration015CacheCatalogSearchPages,
                    },
                ],
            },
        });
        try {
            await orm.migrator.up({ to: '006-cache-artwork' });
            await orm.em
                .getConnection()
                .execute(
                    'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                    [
                        album,
                        'Saved album',
                        'Artist',
                        JSON.stringify([
                            { id: artist, name: 'Artist', joinPhrase: '' },
                        ]),
                    ],
                );
            await orm.em
                .getConnection()
                .execute(
                    'insert into wishlist_entries (album_id, formats) values (?, ?)',
                    [album, '[]'],
                );
            await orm.migrator.up();
        } finally {
            await orm.close();
        }
        const { GET: browse } =
            await import('../src/app/api/artists/[id]/albums/route.ts');
        const { GET: evidence } =
            await import('../src/app/api/artists/[id]/eligibility/route.ts');
        const { listWishlist } = await import('../src/library/store.ts');
        const context = { params: Promise.resolve({ id: artist }) };
        const check = async () =>
            (
                await (
                    await evidence(new Request('http://localhost/'), context)
                ).json()
            ).ineligibleIds;
        const discover = () =>
            browse(new Request('http://localhost/?offset=0'), context);
        assert.equal((await listWishlist())[0]?.title, 'Saved album');
        assert.deepEqual(await check(), []);
        assert.equal((await discover()).status, 200);
        assert.deepEqual(await check(), [album]);
        status = null;
        assert.equal((await discover()).status, 200);
        assert.deepEqual(await check(), [album]);
        const { refreshSavedAlbum } = await import('../src/library/refresh.ts');
        let batch = await refreshSavedAlbum(album);
        while (batch.next) batch = await refreshSavedAlbum(album, batch.next);
        assert.equal(batch.incomplete, true);
        assert.deepEqual(await check(), [album]);
        status = 'Official';
        const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        database.exec(
            'alter table saved_album_eligibility rename to unavailable_eligibility',
        );
        const withoutPersistence = await discover();
        assert.equal(withoutPersistence.status, 200);
        assert.equal((await withoutPersistence.json()).eligibilityError, true);
        database.exec(
            'alter table unavailable_eligibility rename to saved_album_eligibility',
        );
        database.close();
        assert.equal((await discover()).status, 200);
        assert.deepEqual(await check(), []);
        status = 'Pseudo-Release';
        incomplete = true;
        assert.equal((await discover()).status, 502);
        assert.deepEqual(await check(), []);
        batch = await refreshSavedAlbum(album);
        while (batch.next?.phase !== 'eligibility')
            batch = await refreshSavedAlbum(album, batch.next!);
        assert.ok(batch.next);
        batch = await refreshSavedAlbum(album, batch.next);
        assert.ok(batch.next);
        await assert.rejects(refreshSavedAlbum(album, batch.next), /HTTP 500/u);
        assert.deepEqual(await check(), []);
        failLaterPage = false;
        while (batch.next) batch = await refreshSavedAlbum(album, batch.next);
        assert.deepEqual(await check(), [album]);
    } finally {
        if (oldDirectory === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = oldDirectory;
        if (oldCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = oldCatalog;
        if (oldArtwork === undefined) delete process.env.DISCFOLIO_ARTWORK_URL;
        else process.env.DISCFOLIO_ARTWORK_URL = oldArtwork;
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        rmSync(directory, { recursive: true, force: true });
    }
});
