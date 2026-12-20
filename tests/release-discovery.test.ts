import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { register } from 'tsx/esm/api';

register();

const { GET, POST, PUT } =
    await import('../src/app/api/albums/[id]/releases/route.ts');
const { createDatabaseConfig } = await import('../src/db/config.ts');
const { changeLibrary, findSavedAlbum, findWishedAlbum } =
    await import('../src/library/store.ts');

test('discovering Releases for an unsaved Album caches results without collection membership', async () => {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'discovery-'),
    );
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const id = '00000000-0000-4000-8000-000000000001';
    const releaseId = '00000000-0000-4000-8000-000000000002';
    const context = { params: Promise.resolve({ id }) };
    let offline = false;
    let incomplete = false;
    let doubleLp = false;
    let omitted = false;
    let paged = false;
    let title = 'Album';
    const catalog = createServer((request, response) => {
        if (offline) {
            response.writeHead(500).end();
            return;
        }
        response.setHeader('Content-Type', 'application/json');
        const offset = Number(
            new URL(request.url ?? '/', 'http://localhost').searchParams.get(
                'offset',
            ),
        );
        response.end(
            JSON.stringify(
                request.url?.startsWith('/release-group/')
                    ? {
                          id,
                          title: 'Album',
                          'primary-type': 'Album',
                          'artist-credit': [{ artist: { name: 'Artist' } }],
                      }
                    : {
                          count: omitted ? 0 : paged ? 2 : 1,
                          releases: omitted
                              ? []
                              : [
                                    {
                                        id:
                                            paged && offset > 0
                                                ? '00000000-0000-4000-8000-000000000003'
                                                : releaseId,
                                        title,
                                        status: 'Official',
                                        'release-group': {
                                            'primary-type': 'Album',
                                            'secondary-types': ['EP'],
                                        },
                                        ...(incomplete
                                            ? {}
                                            : {
                                                  media: [
                                                      { format: 'CD' },
                                                      {
                                                          format: doubleLp
                                                              ? '12" Vinyl (2xLP)'
                                                              : '12" Vinyl',
                                                      },
                                                  ],
                                              }),
                                    },
                                ],
                      },
            ),
        );
    });
    catalog.listen(0, '127.0.0.1');
    await once(catalog, 'listening');
    const address = catalog.address();
    assert.ok(address && typeof address !== 'string');
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    try {
        const config = createDatabaseConfig(directory);
        const orm = await MikroORM.init({
            ...config,
            migrations: { ...config.migrations, snapshot: false },
        });
        try {
            await orm.migrator.up();
        } finally {
            await orm.close();
        }
        const url = `http://localhost/api/albums/${id}/releases`;
        const discovered = await PUT(
            new Request(url, { method: 'PUT' }),
            context,
        );
        assert.equal(discovered.status, 200, await discovered.clone().text());
        const discoveredPage = await discovered.json();
        assert.equal(discoveredPage.releases[0].id, releaseId);
        assert.deepEqual(discoveredPage.releases[0].metadataSources, {
            title: 'musicbrainz',
            status: 'musicbrainz',
            formats: 'musicbrainz',
            formatDescriptions: 'musicbrainz',
        });
        assert.deepEqual(
            discoveredPage.releases[0].metadataValues.formatDescriptions
                .musicbrainz,
            ['CD', '12" Vinyl'],
        );
        const cached = await GET(new Request(url), context);
        const cachedPage = await cached.json();
        assert.equal(cachedPage.releases[0].id, releaseId);
        assert.deepEqual(cachedPage.releases[0].vinylSizes, ['12-inch']);
        assert.deepEqual(
            cachedPage.releases[0].metadataValues.formatDescriptions
                .musicbrainz,
            ['CD', '12" Vinyl'],
        );
        assert.equal(cachedPage.releases[0].vinylCount, 1);
        assert.equal(cachedPage.releases[0].lpCount, null);
        assert.equal(cachedPage.releases[0].mediaKnown, true);
        doubleLp = true;
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            200,
        );
        const doubleLpRelease = (
            await (await GET(new Request(url), context)).json()
        ).releases[0];
        assert.equal(doubleLpRelease.vinylCount, 2);
        assert.equal(doubleLpRelease.lpCount, 2);
        doubleLp = false;
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            200,
        );
        assert.deepEqual(cachedPage.releases[0].classifications, [
            { name: 'Album', appliesTo: 'album-group' },
            { name: 'EP', appliesTo: 'album-group' },
        ]);
        assert.equal(cachedPage.fresh, true);
        const now = Date.now;
        try {
            const started = now();
            Date.now = () => started + 30 * 24 * 60 * 60 * 1000;
            assert.equal(
                (await (await GET(new Request(url), context)).json()).fresh,
                false,
            );
        } finally {
            Date.now = now;
        }
        assert.equal(await findSavedAlbum(id), null);
        assert.equal(await findWishedAlbum(id), null);
        const corrected = await POST(
            new Request(url, {
                method: 'POST',
                body: JSON.stringify({
                    releaseId,
                    editionId: null,
                    standard: false,
                }),
            }),
            context,
        );
        assert.equal(corrected.status, 200);
        const fixture = await MikroORM.init(createDatabaseConfig(directory));
        try {
            const db = fixture.em.getConnection();
            await db.execute(
                'insert into copies (id, album_id, release_id) values (?, ?, ?)',
                ['copy-1', id, releaseId],
            );
            await db.execute(
                "insert into wishlist_selections (id, album_id, release_id, formats) values (?, ?, ?, '[]')",
                ['wish-1', id, releaseId],
            );
        } finally {
            await fixture.close();
        }
        title = 'Updated pressing';
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            200,
        );
        let current = await (await GET(new Request(url), context)).json();
        assert.equal(current.releases[0].title, 'Updated pressing');
        assert.equal(current.releases[0].standard, false);
        omitted = true;
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            200,
        );
        current = await (await GET(new Request(url), context)).json();
        assert.equal(current.releases[0].title, 'Updated pressing');
        assert.equal(current.releases[0].standard, false);
        const check = await MikroORM.init(createDatabaseConfig(directory));
        try {
            assert.equal(
                (
                    await check.em
                        .getConnection()
                        .execute('select id from copies where release_id = ?', [
                            releaseId,
                        ])
                ).length,
                1,
            );
            assert.equal(
                (
                    await check.em
                        .getConnection()
                        .execute(
                            'select id from wishlist_selections where release_id = ?',
                            [releaseId],
                        )
                ).length,
                1,
            );
        } finally {
            await check.close();
        }
        offline = true;
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            502,
        );
        current = await (await GET(new Request(url), context)).json();
        assert.equal(current.fresh, false);
        assert.equal(current.releases[0].title, 'Updated pressing');
        offline = false;
        omitted = false;
        incomplete = true;
        assert.equal(
            (
                await (
                    await PUT(new Request(url, { method: 'PUT' }), context)
                ).json()
            ).incomplete,
            true,
        );
        current = await (await GET(new Request(url), context)).json();
        assert.equal(current.fresh, false);
        assert.equal(current.releases[0].vinylCount, 1);
        assert.deepEqual(current.releases[0].vinylSizes, ['12-inch']);
        paged = true;
        const firstPage = await (
            await PUT(new Request(url, { method: 'PUT' }), context)
        ).json();
        assert.equal(firstPage.nextOffset, 1);
        assert.equal(
            (await (await GET(new Request(url), context)).json()).fresh,
            false,
        );
        offline = true;
        const nextUrl = `${url}?offset=1&token=${firstPage.discoveryToken}`;
        assert.equal(
            (await PUT(new Request(nextUrl, { method: 'PUT' }), context))
                .status,
            502,
        );
        assert.equal(
            (await (await GET(new Request(url), context)).json()).fresh,
            false,
        );
        offline = false;
        incomplete = false;
        const lastPage = await (
            await PUT(new Request(nextUrl, { method: 'PUT' }), context)
        ).json();
        assert.equal(lastPage.incomplete, true);
        assert.equal(
            (await (await GET(new Request(url), context)).json()).fresh,
            false,
        );
        offline = true;
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            502,
        );
        current = await (await GET(new Request(url), context)).json();
        assert.equal(current.fresh, false);
        assert.equal(current.releases[0].title, 'Updated pressing');
        const saved = await changeLibrary(id, { mode: 'add', formats: ['cd'] });
        assert.deepEqual(saved?.formats, ['cd']);
        assert.equal(await findWishedAlbum(id), null);
        offline = false;
        paged = false;
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            200,
        );
        const cleanup = await MikroORM.init(createDatabaseConfig(directory));
        try {
            await cleanup.em.getConnection().execute('delete from copies');
            await cleanup.em
                .getConnection()
                .execute('delete from wishlist_selections');
        } finally {
            await cleanup.close();
        }
        await changeLibrary(id, {
            mode: 'replace',
            formats: [],
            confirmRemoval: true,
        });
        await changeLibrary(id, { mode: 'add', formats: ['cd'] });
        assert.equal(
            (await (await GET(new Request(url), context)).json()).fresh,
            false,
        );
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        await new Promise<void>((resolve, reject) =>
            catalog.close((error) => (error ? reject(error) : resolve())),
        );
        rmSync(directory, { recursive: true, force: true });
    }
});

test('completed catalog discovery reconciles saved Releases and preserves collection entries', async () => {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'discovery-reconciliation-'),
    );
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const id = '00000000-0000-4000-8000-000000000001';
    const musicBrainzReleaseId = '00000000-0000-4000-8000-000000000002';
    const discogsReleaseId = '12345';
    const context = { params: Promise.resolve({ id }) };
    const catalog = createServer((_request, response) => {
        response.setHeader('Content-Type', 'application/json');
        response.end(
            JSON.stringify({
                count: 1,
                releases: [
                    {
                        id: musicBrainzReleaseId,
                        title: 'Album',
                        status: 'Official',
                        date: '1999',
                        media: [{ format: 'Vinyl' }],
                    },
                ],
            }),
        );
    });
    catalog.listen(0, '127.0.0.1');
    await once(catalog, 'listening');
    const address = catalog.address();
    assert.ok(address && typeof address !== 'string');
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;

    try {
        const config = createDatabaseConfig(directory);
        const orm = await MikroORM.init({
            ...config,
            migrations: { ...config.migrations, snapshot: false },
        });
        try {
            await orm.migrator.up();
            const db = orm.em.getConnection();
            await db.execute(
                'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                [id, 'Album', 'Artist', '[]'],
            );
            await db.execute(
                'insert into catalog_releases (id, album_id, title, date, formats, uncertain, standard, metadata_values, source_ids) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    musicBrainzReleaseId,
                    id,
                    'Album',
                    '1999',
                    '["vinyl"]',
                    0,
                    1,
                    JSON.stringify({
                        label: { musicbrainz: 'Example Records' },
                        catalogNumber: { musicbrainz: 'EX 001' },
                    }),
                    JSON.stringify({ musicbrainz: musicBrainzReleaseId }),
                ],
            );
            await db.execute(
                'insert into catalog_releases (id, album_id, title, date, formats, uncertain, standard, metadata_values, source_ids) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    '10000000-0000-4000-8000-000000000001',
                    id,
                    'Discogs pressing',
                    '1999',
                    '["vinyl"]',
                    1,
                    0,
                    JSON.stringify({
                        label: { discogs: 'Example Records' },
                        catalogNumber: { discogs: 'EX-001' },
                    }),
                    JSON.stringify({ discogs: discogsReleaseId }),
                ],
            );
            await db.execute(
                'insert into copies (id, album_id, release_id, date_added) values (?, ?, ?, ?)',
                [
                    '20000000-0000-4000-8000-000000000001',
                    id,
                    '10000000-0000-4000-8000-000000000001',
                    '2024-01-01',
                ],
            );
            await db.execute(
                'insert into wishlist_selections (id, album_id, release_id, formats, date_added) values (?, ?, ?, ?, ?)',
                [
                    '30000000-0000-4000-8000-000000000001',
                    id,
                    '10000000-0000-4000-8000-000000000001',
                    '[]',
                    '2024-02-02',
                ],
            );
        } finally {
            await orm.close();
        }

        const response = await PUT(
            new Request(`http://localhost/api/albums/${id}/releases`, {
                method: 'PUT',
            }),
            context,
        );
        assert.equal(response.status, 200, await response.clone().text());
        const check = await MikroORM.init(createDatabaseConfig(directory));
        try {
            const db = check.em.getConnection();
            const releases = await db.execute(
                'select id, source_ids from catalog_releases',
            );
            assert.equal(releases.length, 1);
            const [reconciledRelease] = releases;
            assert.ok(reconciledRelease);
            assert.deepEqual(JSON.parse(reconciledRelease.source_ids), {
                musicbrainz: musicBrainzReleaseId,
                discogs: discogsReleaseId,
            });
            assert.equal(
                (await db.execute('select release_id from copies'))[0]
                    ?.release_id,
                musicBrainzReleaseId,
            );
            assert.equal(
                (
                    await db.execute(
                        'select release_id from wishlist_selections',
                    )
                )[0]?.release_id,
                musicBrainzReleaseId,
            );
        } finally {
            await check.close();
        }
    } finally {
        await new Promise<void>((resolve, reject) =>
            catalog.close((error) => (error ? reject(error) : resolve())),
        );
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        rmSync(directory, { recursive: true, force: true });
    }
});
