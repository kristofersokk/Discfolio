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
        const saved = await PUT(
            new Request(`http://localhost/api/wishlist/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'save', formats: [] }),
            }),
            context,
        );
        assert.equal(saved.status, 200);
        const getImage = () =>
            GET(
                new Request(
                    `http://localhost/api/albums/${id}/artwork?edition=standard`,
                ),
                context,
            );
        const image = await getImage();
        assert.equal(image.status, 200);
        assert.deepEqual(Buffer.from(await image.arrayBuffer()), pixel);
        const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        try {
            database
                .prepare('delete from cached_artwork where album_id = ?')
                .run(id);
        } finally {
            database.close();
        }
        slow = false;
        artworkStatus = 503;
        assert.equal((await getImage()).status, 503);
        artworkStatus = 404;
        assert.equal((await getImage()).status, 404);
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
                        request.url.includes(releaseId) ? editionPixel : pixel,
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
                ],
            },
        });
        try {
            await orm.migrator.up({ to: '005-catalog-releases' });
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
        } finally {
            await orm.close();
        }
        const { PUT } = await import('../src/app/api/library/[id]/route.ts');
        const { GET } =
            await import('../src/app/api/albums/[id]/artwork/route.ts');
        const context = { params: Promise.resolve({ id }) };
        const image = () =>
            GET(
                new Request(`http://localhost/api/albums/${id}/artwork`),
                context,
            );
        assert.equal((await image()).status, 404);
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
        const groupBatch = await refreshSavedAlbum(id, firstRefresh.next);
        assert.equal(artworkRequests, artworkBeforeRetry + 1);
        assert.ok(groupBatch.next);
        failReleasePage = true;
        await assert.rejects(
            refreshSavedAlbum(id, groupBatch.next),
            /HTTP 500/u,
        );
        failReleasePage = false;
        const releaseBatch = await refreshSavedAlbum(id, groupBatch.next);
        assert.equal(albumRequests, albumsBeforeRetry);
        assert.equal(artworkRequests, artworkBeforeRetry + 1);
        assert.ok(releaseBatch.next);
        const eligibilityBatch = await refreshSavedAlbum(id, releaseBatch.next);
        assert.ok(eligibilityBatch.next);
        const releaseArtworkBatch = await refreshSavedAlbum(
            id,
            eligibilityBatch.next,
        );
        assert.equal(artworkRequests, artworkBeforeRetry + 2);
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
            .prepare('delete from cached_artwork where album_id = ?')
            .run(id);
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
            GET(
                new Request(
                    `http://localhost/api/albums/${id}/artwork?edition=${edition.id}`,
                ),
                context,
            );
        const clearGroup = new DatabaseSync(database);
        clearGroup
            .prepare(
                'delete from cached_artwork where album_id = ? and source = ?',
            )
            .run(id, `group:${id}`);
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
        assert.equal((await image()).status, 404);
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
        assert.equal((await image()).status, 503);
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
