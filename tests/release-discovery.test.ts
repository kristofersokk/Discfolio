import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { register } from 'tsx/esm/api';

register();

const { GET, PUT } = await import('@/app/api/albums/[id]/releases/route');
const { createDatabaseConfig } = await import('@/db/config');
const { catalogReleaseSchema } = await import('@/library/schemas');
const { listSelectedAlbums, saveEditionSelections } =
    await import('@/library/selections');
const { madeFrom } = await import('./support/made-from.ts');

/** Saves a CD Copy of the Album's Unknown edition in the Library. */
async function saveToLibrary(id: string) {
    return saveEditionSelections(id, {
        list: 'library',
        madeFrom: await madeFrom(id),
        confirmedCopyIds: [],
        removeReleaseIds: [],
        album: {
            id,
            title: 'Album',
            artist: 'Artist',
            year: null,
            credits: [],
        },
        selections: [
            {
                editionId: null,
                formats: ['cd'],
                releaseIds: [],
                removeWishReleaseIds: [],
            },
        ],
    });
}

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
                          'release-count': omitted ? 0 : paged ? 2 : 1,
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
                                        'label-info': [],
                                        'artist-credit': [],
                                        'release-group': {
                                            'primary-type': 'Album',
                                            'secondary-types': ['EP'],
                                        },
                                        media: incomplete
                                            ? [null]
                                            : [
                                                  { format: 'CD', tracks: [] },
                                                  {
                                                      format: doubleLp
                                                          ? '12" Vinyl (2xLP)'
                                                          : '12" Vinyl',
                                                      tracks: [],
                                                  },
                                              ],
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
            discs: 'musicbrainz',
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
            { name: 'Album' },
            { name: 'EP' },
        ]);
        // Releases stored before the scope of classifications was dropped
        // still have it.
        const stored = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        try {
            stored
                .prepare(
                    'update catalog_releases set classifications = ? where id = ?',
                )
                .run(
                    JSON.stringify([
                        { name: 'Album', appliesTo: 'album-group' },
                    ]),
                    releaseId,
                );
        } finally {
            stored.close();
        }
        const scoped = await GET(new Request(url), context);
        assert.equal(scoped.status, 200);
        assert.deepEqual(
            catalogReleaseSchema.parse((await scoped.json()).releases[0])
                .classifications,
            [{ name: 'Album' }],
        );
        assert.equal(cachedPage.fresh, true);
        assert.equal(cachedPage.incomplete, false);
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
        assert.deepEqual(await listSelectedAlbums('library', id), []);
        assert.deepEqual(await listSelectedAlbums('wishlist', id), []);
        const editionId: string = cachedPage.releases[0].editionId;
        assert.ok(editionId);
        const fixture = await MikroORM.init(createDatabaseConfig(directory));
        try {
            const db = fixture.em.getConnection();
            await db.execute(
                'insert into copies (id, album_id, edition_id, release_id) values (?, ?, ?, ?)',
                ['copy-1', id, editionId, releaseId],
            );
            await db.execute(
                "insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, '[]')",
                ['wish-1', id, editionId, releaseId],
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
        assert.equal(current.releases[0].editionId, editionId);
        omitted = true;
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            200,
        );
        current = await (await GET(new Request(url), context)).json();
        assert.equal(current.releases[0].title, 'Updated pressing');
        assert.equal(current.releases[0].editionId, editionId);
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
        assert.equal(current.fresh, true);
        assert.equal(current.incomplete, true);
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
        current = await (await GET(new Request(url), context)).json();
        assert.equal(current.fresh, true);
        assert.equal(current.incomplete, true);
        offline = true;
        assert.equal(
            (await PUT(new Request(url, { method: 'PUT' }), context)).status,
            502,
        );
        current = await (await GET(new Request(url), context)).json();
        assert.equal(current.fresh, false);
        assert.equal(current.releases[0].title, 'Updated pressing');
        await saveToLibrary(id);
        assert.deepEqual(
            (await listSelectedAlbums('library', id)).map(
                (entry) => entry.formats,
            ),
            [['cd']],
        );
        assert.deepEqual(
            (await listSelectedAlbums('wishlist', id)).map(
                (entry) => entry.formats,
            ),
            [[]],
        );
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
            // An Album that is not stored any more is not fresh when it is
            // saved again.
            await cleanup.em
                .getConnection()
                .execute('delete from saved_albums where id = ?', [id]);
        } finally {
            await cleanup.close();
        }
        await saveToLibrary(id);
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
