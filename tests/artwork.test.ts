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

const id = '00000000-0000-0000-0000-000000000001';
const releaseId = '00000000-0000-4000-8000-000000000011';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);
const editionPixel = Buffer.concat([pixel, Buffer.from('edition')]);

test('wishlist artwork loads when the artwork service responds slowly', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-wish-artwork-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const previousArtwork = process.env.DISCFOLIO_ARTWORK_URL;
    let artworkStatus = 200;
    let slow = true;
    const server = createServer((request, response) => {
        if (request.url?.includes('front-250')) {
            if (artworkStatus !== 200) {
                response.writeHead(artworkStatus).end();
                return;
            }
            setTimeout(
                () =>
                    response
                        .writeHead(200, { 'Content-Type': 'image/png' })
                        .end(pixel),
                slow ? 2000 : 0,
            );
        } else {
            response.setHeader('Content-Type', 'application/json');
            response.end(
                JSON.stringify({
                    id,
                    title: 'Kid A',
                    'primary-type': 'Album',
                    'artist-credit': [{ artist: { name: 'Radiohead' } }],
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
            await orm.migrator.up();
        } finally {
            await orm.close();
        }
        const { PUT } = await import('../src/app/api/wishlist/[id]/route.ts');
        const { GET } =
            await import('../src/app/api/albums/[id]/artwork/route.ts');
        const context = { params: Promise.resolve({ id }) };
        const requestArtwork = async (edition?: string) => {
            const url = new URL(`http://localhost/api/albums/${id}/artwork`);
            if (edition) url.searchParams.set('edition', edition);
            let response = await GET(new Request(url), context);
            if (response.status === 307) {
                response = await GET(
                    new Request(
                        new URL(response.headers.get('Location')!, url),
                    ),
                    context,
                );
            }
            return response;
        };
        const unsavedArtwork = await requestArtwork();
        assert.equal(unsavedArtwork.status, 200);
        assert.deepEqual(
            Buffer.from(await unsavedArtwork.arrayBuffer()),
            pixel,
        );
        assert.equal(
            unsavedArtwork.headers.get('Cache-Control'),
            'public, max-age=604800, immutable',
        );
        const cachedBeforeSave = new DatabaseSync(
            join(directory, 'discfolio.sqlite'),
        );
        try {
            assert.deepEqual(
                {
                    ...cachedBeforeSave
                        .prepare(
                            'select content_type, data from cached_artwork where source = ?',
                        )
                        .get(`group:${id}`),
                },
                { content_type: 'image/png', data: pixel.toString('base64') },
            );
            assert.equal(
                cachedBeforeSave
                    .prepare(
                        'select count(*) as count from saved_albums where id = ?',
                    )
                    .get(id)?.count,
                0,
            );
        } finally {
            cachedBeforeSave.close();
        }
        const saved = await PUT(
            new Request(`http://localhost/api/wishlist/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'save', formats: [] }),
            }),
            context,
        );
        assert.equal(saved.status, 200);
        const getImage = () => requestArtwork('standard');
        const image = await getImage();
        assert.equal(image.status, 200);
        assert.deepEqual(Buffer.from(await image.arrayBuffer()), pixel);
        const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        try {
            database
                .prepare('delete from cached_artwork where source = ?')
                .run(`group:${id}`);
        } finally {
            database.close();
        }
        slow = false;
        artworkStatus = 503;
        const unavailable = await getImage();
        assert.equal(unavailable.status, 503);
        assert.equal(unavailable.headers.get('Cache-Control'), 'no-store');
        artworkStatus = 404;
        const missing = await getImage();
        assert.equal(missing.status, 404);
        assert.equal(missing.headers.get('Cache-Control'), 'no-store');
        artworkStatus = 200;
        assert.deepEqual(
            Buffer.from(await (await getImage()).arrayBuffer()),
            pixel,
        );
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        if (previousArtwork === undefined)
            delete process.env.DISCFOLIO_ARTWORK_URL;
        else process.env.DISCFOLIO_ARTWORK_URL = previousArtwork;
        if (server.listening)
            await new Promise<void>((resolve, reject) =>
                server.close((error) => (error ? reject(error) : resolve())),
            );
        rmSync(directory, { recursive: true, force: true });
    }
});

test('saved album artwork is available after the artwork service goes offline', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-artwork-'));
    const database = join(directory, 'discfolio.sqlite');
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const previousArtwork = process.env.DISCFOLIO_ARTWORK_URL;
    let offline = false;
    let releaseAvailable = false;
    let delayRelease = false;
    let groupArtwork = pixel;
    let blankTitle = false;
    let blankReleaseTitle = false;
    let failReleasePage = false;
    let stallMetadata = false;
    let albumRequests = 0;
    let artworkRequests = 0;
    const server = createServer((request, response) => {
        if (request.url?.includes('front-250')) {
            artworkRequests += 1;
            if (request.url.includes(releaseId) && delayRelease) {
                setTimeout(() => response.writeHead(503).end(), 3000);
                return;
            }
            if (
                offline ||
                (request.url.includes(releaseId) && !releaseAvailable)
            )
                response.writeHead(503).end();
            else
                response
                    .writeHead(200, { 'Content-Type': 'image/png' })
                    .end(
                        request.url.includes(releaseId)
                            ? editionPixel
                            : groupArtwork,
                    );
        } else if (request.url?.startsWith('/release?')) {
            if (failReleasePage) {
                response.writeHead(500).end();
                return;
            }
            response.setHeader('Content-Type', 'application/json');
            if (request.url.includes('release-group=')) {
                response.end(
                    JSON.stringify({
                        'release-count': 1,
                        releases: [{ status: 'Official' }],
                    }),
                );
                return;
            }
            response.end(
                JSON.stringify({
                    count: 1,
                    releases: [
                        {
                            id: releaseId,
                            title: blankReleaseTitle ? '  ' : 'Kid A',
                            status: 'Official',
                            media: [{ format: 'CD' }],
                        },
                    ],
                }),
            );
        } else {
            albumRequests += 1;
            if (stallMetadata) {
                const timer = setTimeout(
                    () => response.writeHead(500).end(),
                    20_000,
                );
                request.on('close', () => clearTimeout(timer));
                return;
            }
            response.setHeader('Content-Type', 'application/json');
            response.end(
                JSON.stringify({
                    id,
                    title: blankTitle ? '   ' : 'Kid A',
                    'primary-type': 'Album',
                    'artist-credit': [
                        { artist: { id: releaseId, name: 'Radiohead' } },
                    ],
                }),
            );
        }
    });

    test('artwork requests reject invalid album, edition, and release identifiers clearly', async () => {
        const { GET } =
            await import('../src/app/api/albums/[id]/artwork/route.ts');
        const validId = '00000000-0000-0000-0000-000000000001';
        const request = (url: string, id = validId) =>
            GET(new Request(url), { params: Promise.resolve({ id }) });

        const invalidAlbum = await request(
            'http://localhost/api/albums/not-an-id/artwork',
            'not-an-id',
        );
        assert.equal(invalidAlbum.status, 400);
        assert.match((await invalidAlbum.json()).error, /invalid album id/i);

        const invalidEdition = await request(
            `http://localhost/api/albums/${validId}/artwork?edition=https://example.com/image`,
        );
        assert.equal(invalidEdition.status, 400);
        assert.match(
            (await invalidEdition.json()).error,
            /invalid artwork edition/i,
        );

        const invalidRelease = await request(
            `http://localhost/api/albums/${validId}/artwork?release=https://example.com/image`,
        );
        assert.equal(invalidRelease.status, 400);
        assert.match(
            (await invalidRelease.json()).error,
            /invalid artwork release/i,
        );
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
                    ['legacy', 'Existing album', 'Existing artist', '[]'],
                );
            await orm.em
                .getConnection()
                .execute(
                    'insert into standard_editions (album_id, formats) values (?, ?)',
                    ['legacy', '["vinyl"]'],
                );
            await orm.em
                .getConnection()
                .execute(
                    'insert into cached_artwork (album_id, source, content_type, data) values (?, ?, ?, ?)',
                    ['legacy', 'group:legacy', 'image/png', 'legacy-artwork'],
                );
            await orm.migrator.up();
            const existing = await orm.em
                .getConnection()
                .execute(
                    'select title, formats from saved_albums join standard_editions on saved_albums.id = standard_editions.album_id where saved_albums.id = ?',
                    ['legacy'],
                );
            assert.deepEqual(existing[0], {
                title: 'Existing album',
                formats: '["vinyl"]',
            });
            const existingArtwork = await orm.em
                .getConnection()
                .execute(
                    'select source, content_type, data from cached_artwork where source = ?',
                    ['group:legacy'],
                );
            assert.deepEqual(existingArtwork[0], {
                source: 'group:legacy',
                content_type: 'image/png',
                data: 'legacy-artwork',
            });
        } finally {
            await orm.close();
        }
        const { PUT } = await import('../src/app/api/library/[id]/route.ts');
        const { GET } =
            await import('../src/app/api/albums/[id]/artwork/route.ts');
        const context = { params: Promise.resolve({ id }) };
        const getArtwork = async (url: string) => {
            let response = await GET(new Request(url), context);
            if (response.status === 307)
                response = await GET(
                    new Request(
                        new URL(response.headers.get('Location')!, url),
                    ),
                    context,
                );
            return response;
        };
        const image = () =>
            getArtwork(`http://localhost/api/albums/${id}/artwork`);
        const artworkVersion = async () => {
            const response = await GET(
                new Request(`http://localhost/api/albums/${id}/artwork`),
                context,
            );
            assert.equal(response.status, 307);
            const location = response.headers.get('Location');
            assert.ok(location);
            return new URL(location, 'http://localhost').searchParams.get('v');
        };
        const initialVersion = await artworkVersion();
        assert.equal((await image()).status, 200);
        const saved = await PUT(
            new Request(`http://localhost/api/library/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'add', formats: ['cd'] }),
            }),
            context,
        );
        assert.equal(saved.status, 200);
        blankTitle = true;
        const { refreshSavedAlbum } = await import('../src/library/refresh.ts');
        const firstRefresh = await refreshSavedAlbum(id);
        assert.equal(firstRefresh.incomplete, true);
        assert.ok(firstRefresh.next);
        const { listLibrary } = await import('../src/library/store.ts');
        assert.equal(
            (await listLibrary()).find((album) => album.id === id)?.title,
            'Kid A',
        );
        const albumsBeforeRetry = albumRequests;
        const artworkBeforeRetry = artworkRequests;
        assert.equal(firstRefresh.next.phase, 'album-artwork');
        offline = true;
        const failedArtwork = await refreshSavedAlbum(id, {
            ...firstRefresh.next,
            incomplete: false,
        });
        assert.equal(failedArtwork.incomplete, true);
        assert.equal(await artworkVersion(), initialVersion);
        assert.deepEqual(
            Buffer.from(await (await image()).arrayBuffer()),
            pixel,
        );
        offline = false;
        groupArtwork = editionPixel;
        const groupBatch = await refreshSavedAlbum(id, firstRefresh.next);
        assert.equal(artworkRequests, artworkBeforeRetry + 2);
        assert.ok(groupBatch.next);
        const refreshedVersion = await artworkVersion();
        assert.notEqual(refreshedVersion, initialVersion);
        assert.deepEqual(
            Buffer.from(await (await image()).arrayBuffer()),
            editionPixel,
        );
        groupArtwork = pixel;
        failReleasePage = true;
        await assert.rejects(
            refreshSavedAlbum(id, groupBatch.next),
            /HTTP 500/u,
        );
        failReleasePage = false;
        const releaseBatch = await refreshSavedAlbum(id, groupBatch.next);
        assert.equal(albumRequests, albumsBeforeRetry);
        assert.equal(artworkRequests, artworkBeforeRetry + 2);
        assert.ok(releaseBatch.next);
        const eligibilityBatch = await refreshSavedAlbum(id, releaseBatch.next);
        assert.ok(eligibilityBatch.next);
        const releaseArtworkBatch = await refreshSavedAlbum(
            id,
            eligibilityBatch.next,
        );
        assert.equal(artworkRequests, artworkBeforeRetry + 3);
        assert.equal(releaseArtworkBatch.next, null);
        assert.equal(releaseArtworkBatch.incomplete, true);
        await assert.rejects(
            refreshSavedAlbum(id, firstRefresh.next),
            /expired/iu,
        );
        blankTitle = false;
        blankReleaseTitle = true;
        const { listCatalogReleases } =
            await import('../src/library/editions.ts');
        const blankRelease = await listCatalogReleases(id, 0, true);
        assert.equal(blankRelease.incomplete, true);
        assert.equal(blankRelease.releases[0]?.title, 'Kid A');
        blankReleaseTitle = false;
        stallMetadata = true;
        const stalledAt = Date.now();
        await assert.rejects(refreshSavedAlbum(id));
        assert.ok(Date.now() - stalledAt < 12_000);
        stallMetadata = false;
        const clearRefreshArtwork = new DatabaseSync(database);
        clearRefreshArtwork
            .prepare('delete from cached_artwork where source = ?')
            .run(`group:${id}`);
        clearRefreshArtwork.close();
        const databaseConnection = new DatabaseSync(database);
        try {
            databaseConnection.exec(
                'alter table cached_artwork rename to unavailable_artwork',
            );
            const lookupFailure = await image();
            assert.equal(lookupFailure.status, 500);
            assert.match(
                (await lookupFailure.json()).error,
                /artwork storage failed/i,
            );
            databaseConnection.exec(
                'alter table unavailable_artwork rename to cached_artwork',
            );
            databaseConnection.exec(
                "create trigger fail_artwork before insert on cached_artwork begin select raise(abort, 'storage unavailable'); end",
            );
            const failed = await image();
            assert.equal(failed.status, 500);
            assert.match(
                (await failed.json()).error,
                /artwork storage failed/i,
            );
            databaseConnection.exec('drop trigger fail_artwork');
        } finally {
            databaseConnection.close();
        }
        const online = await image();
        assert.equal(online.status, 200);
        assert.deepEqual(Buffer.from(await online.arrayBuffer()), pixel);
        offline = true;
        const cached = await image();
        assert.equal(cached.status, 200);
        assert.deepEqual(Buffer.from(await cached.arrayBuffer()), pixel);
        offline = false;
        const { POST: editionChange } =
            await import('../src/app/api/albums/[id]/editions/route.ts');
        const { PUT: releases, POST: assign } =
            await import('../src/app/api/albums/[id]/releases/route.ts');
        const post = (body: unknown) =>
            new Request('http://localhost/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
        const created = await editionChange(
            post({
                action: 'create',
                name: 'Deluxe',
                list: 'wishlist',
                formats: [],
            }),
            context,
        );
        assert.equal(created.status, 200);
        const edition: { id: string } = await created.json();
        assert.equal(
            (
                await releases(
                    new Request('http://localhost/', { method: 'PUT' }),
                    context,
                )
            ).status,
            200,
        );
        assert.equal(
            (
                await assign(
                    post({ releaseId, editionId: edition.id, standard: false }),
                    context,
                )
            ).status,
            200,
        );
        const namedImage = () =>
            getArtwork(
                `http://localhost/api/albums/${id}/artwork?edition=${edition.id}`,
            );
        const clearGroup = new DatabaseSync(database);
        clearGroup
            .prepare('delete from cached_artwork where source = ?')
            .run(`group:${id}`);
        clearGroup.close();
        delayRelease = true;
        const start = Date.now();
        assert.deepEqual(
            Buffer.from(await (await namedImage()).arrayBuffer()),
            pixel,
        );
        assert.ok(Date.now() - start < 2500);
        delayRelease = false;
        assert.deepEqual(
            Buffer.from(await (await namedImage()).arrayBuffer()),
            pixel,
        );
        releaseAvailable = true;
        const named = await namedImage();
        assert.equal(named.status, 200);
        assert.deepEqual(Buffer.from(await named.arrayBuffer()), editionPixel);
        offline = true;
        assert.deepEqual(
            Buffer.from(await (await namedImage()).arrayBuffer()),
            editionPixel,
        );
        const replace = (confirmRemoval: boolean) =>
            PUT(
                new Request(`http://localhost/api/library/${id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        mode: 'replace',
                        formats: [],
                        confirmRemoval,
                    }),
                }),
                context,
            );
        assert.equal((await replace(false)).status, 200);
        assert.deepEqual(
            Buffer.from(await (await namedImage()).arrayBuffer()),
            editionPixel,
        );
        const removeNamed = (confirmRemoval: boolean) =>
            editionChange(
                post({
                    action: 'remove',
                    id: edition.id,
                    list: 'wishlist',
                    confirmRemoval,
                }),
                context,
            );
        assert.equal((await removeNamed(false)).status, 409);
        assert.deepEqual(
            Buffer.from(await (await namedImage()).arrayBuffer()),
            editionPixel,
        );
        assert.equal((await removeNamed(true)).status, 200);
        assert.equal((await image()).status, 200);
        assert.equal(
            (
                await PUT(
                    new Request(`http://localhost/api/library/${id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ mode: 'add', formats: ['cd'] }),
                    }),
                    context,
                )
            ).status,
            200,
        );
        assert.equal((await image()).status, 200);
        const abandoned = await refreshSavedAlbum(id);
        assert.ok(abandoned.next);
        assert.equal((await replace(true)).status, 200);
        assert.equal(
            (
                await PUT(
                    new Request(`http://localhost/api/library/${id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ mode: 'add', formats: ['cd'] }),
                    }),
                    context,
                )
            ).status,
            200,
        );
        await assert.rejects(
            refreshSavedAlbum(id, abandoned.next),
            /expired/iu,
        );
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        if (previousArtwork === undefined)
            delete process.env.DISCFOLIO_ARTWORK_URL;
        else process.env.DISCFOLIO_ARTWORK_URL = previousArtwork;
        try {
            if (server.listening)
                await new Promise<void>((resolve, reject) =>
                    server.close((error) =>
                        error ? reject(error) : resolve(),
                    ),
                );
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    }
});
