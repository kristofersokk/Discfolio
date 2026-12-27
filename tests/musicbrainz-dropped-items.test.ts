import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as searchAlbums } from '@/app/api/albums/search/route';
import { GET as browseDiscography } from '@/app/api/artists/[id]/albums/route';
import { GET as searchArtists } from '@/app/api/artists/search/route';
import { readAlbumPage, readArtistPage } from '@/app/catalog-response';
import { createDatabaseConfig } from '@/db/config';

// Lenient parsing drops an invalid list item, such as `null`. These tests
// check that the callers still page by what MusicBrainz sent and do not read
// a shorter list as a complete one.

type Json = Record<string, unknown>;

const artistId = '00000000-0000-4000-8000-000000000090';
const albumId = '00000000-0000-4000-8000-000000000001';

const albumGroup: Json = {
    id: albumId,
    title: 'Kid A',
    'primary-type': 'Album',
    'first-release-date': '2000-10-02',
    'artist-credit': [
        { name: 'Radiohead', artist: { id: artistId, name: 'Radiohead' } },
    ],
};

/** Serves `respond(url)` as MusicBrainz, with a fresh database. */
async function withCatalog(
    t: TestContext,
    respond: (url: URL) => Json,
): Promise<URL[]> {
    t.mock.method(console, 'warn', () => undefined);
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'dropped-items-'),
    );
    const requests: URL[] = [];
    const catalog = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        requests.push(url);
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(respond(url)));
    });
    catalog.listen(0, '127.0.0.1');
    await once(catalog, 'listening');
    const address = catalog.address();
    assert.ok(address && typeof address !== 'string');
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    t.after(async () => {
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
    });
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
    return requests;
}

async function json(response: Response): Promise<Json> {
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
}

test('a dropped Release Group still counts towards the next album search offset', async (t) => {
    await withCatalog(t, () => ({
        count: 30,
        'release-groups': [albumGroup, null],
    }));
    const page = await json(
        await searchAlbums(
            new Request('http://localhost/api/albums/search?q=kid'),
        ),
    );
    assert.equal((page.albums as Json[]).length, 1);
    assert.equal(page.nextOffset, 2);
});

test('a dropped Artist still counts towards the next artist search offset', async (t) => {
    await withCatalog(t, () => ({
        count: 30,
        artists: [{ id: artistId, name: 'Radiohead' }, null],
    }));
    const page = await json(
        await searchArtists(
            new Request('http://localhost/api/artists/search?q=radiohead'),
        ),
    );
    assert.equal((page.artists as Json[]).length, 1);
    assert.equal(page.nextOffset, 2);
});

test('dropped items still count towards the next discography and artist Release offsets', async (t) => {
    const requests = await withCatalog(t, (url) => {
        if (url.pathname === '/release-group')
            return {
                'release-group-count': 60,
                'release-groups': [albumGroup, null],
            };
        if (url.searchParams.has('artist'))
            return {
                'release-count': 300,
                releases: [
                    { status: 'Official', 'release-group': { id: albumId } },
                    null,
                ],
            };
        throw new Error(`Unexpected request ${url.href}`);
    });
    const discography = (offset: number) =>
        browseDiscography(
            new Request(
                `http://localhost/api/artists/${artistId}/albums?offset=${offset}`,
            ),
            { params: Promise.resolve({ id: artistId }) },
        );
    const first = await json(await discography(0));
    assert.deepEqual(first.eligibleIds, [albumId]);
    assert.equal(first.nextOffset, 2);
    await json(await discography(2));
    assert.deepEqual(
        requests
            .filter((url) => url.searchParams.has('artist'))
            .map((url) => [url.pathname, url.searchParams.get('offset')]),
        [
            ['/release-group', '0'],
            ['/release', '0'],
            ['/release-group', '2'],
            ['/release', '2'],
        ],
    );
});

test('an Album whose other Releases are Pseudo-Releases has unknown eligibility when a Release was dropped', async (t) => {
    const requests = await withCatalog(t, (url) => {
        if (url.pathname === '/release-group')
            return { 'release-group-count': 1, 'release-groups': [albumGroup] };
        if (url.searchParams.has('artist'))
            return { 'release-count': 0, releases: [] };
        const offset = url.searchParams.get('offset');
        return {
            'release-count': 3,
            releases:
                offset === '0'
                    ? [null, { status: 'Pseudo-Release' }]
                    : [{ status: 'Pseudo-Release' }],
        };
    });
    const page = await json(
        await browseDiscography(
            new Request(`http://localhost/api/artists/${artistId}/albums`),
            { params: Promise.resolve({ id: artistId }) },
        ),
    );
    assert.deepEqual(
        (page.albums as Json[]).map((album) => album.id),
        [albumId],
    );
    assert.deepEqual(page.pseudoOnlyIds, []);
    assert.deepEqual(page.ineligibleIds, []);
    assert.deepEqual(page.eligibleIds, []);
    assert.deepEqual(
        requests
            .filter((url) => url.searchParams.get('release-group') === albumId)
            .map((url) => url.searchParams.get('offset')),
        ['0', '2'],
    );
});

test('an Album whose listed Releases lost an item is not taken for a Pseudo-Release only one', async (t) => {
    const group = {
        ...albumGroup,
        count: 2,
        releases: [{ status: 'Pseudo-Release' }, null],
    };
    await withCatalog(t, (url) => {
        if (url.pathname === '/release')
            return { 'release-count': 0, releases: [] };
        return url.searchParams.has('query')
            ? { count: 1, 'release-groups': [group] }
            : { 'release-group-count': 1, 'release-groups': [group] };
    });
    const found = await json(
        await searchAlbums(
            new Request('http://localhost/api/albums/search?q=kid'),
        ),
    );
    assert.deepEqual(
        (found.albums as Json[]).map((album) => album.id),
        [albumId],
    );
    const page = await json(
        await browseDiscography(
            new Request(`http://localhost/api/artists/${artistId}/albums`),
            { params: Promise.resolve({ id: artistId }) },
        ),
    );
    assert.deepEqual(
        (page.albums as Json[]).map((album) => album.id),
        [albumId],
    );
    assert.deepEqual(page.pseudoOnlyIds, []);
    assert.deepEqual(page.ineligibleIds, []);
    assert.deepEqual(page.eligibleIds, []);
});

test('a search result with an invalid ID is dropped without the others, but not when none is left', async (t) => {
    t.mock.method(console, 'error', () => undefined);
    const invalid = { ...albumGroup, id: 'not an MBID' };
    let groups: Json[] = [invalid, albumGroup];
    await withCatalog(t, () => ({ count: 30, 'release-groups': groups }));
    const search = (query: string) =>
        searchAlbums(
            new Request(`http://localhost/api/albums/search?q=${query}`),
        );
    const page = await json(await search('kid'));
    assert.deepEqual(
        (page.albums as Json[]).map((album) => album.id),
        [albumId],
    );
    assert.equal(page.nextOffset, 2);
    groups = [invalid];
    assert.equal((await search('amnesiac')).status, 502);
});

test('a search page says that it lost an item, also from the search cache', async (t) => {
    let lost: null[] = [null];
    const requests = await withCatalog(t, (url) =>
        url.pathname === '/artist'
            ? {
                  count: 1 + lost.length,
                  artists: [{ id: artistId, name: 'Radiohead' }, ...lost],
              }
            : {
                  count: 1 + lost.length,
                  'release-groups': [albumGroup, ...lost],
              },
    );
    const search = async (query: string) => [
        readArtistPage(
            await json(
                await searchArtists(
                    new Request(
                        `http://localhost/api/artists/search?q=${query}`,
                    ),
                ),
            ),
        ),
        readAlbumPage(
            await json(
                await searchAlbums(
                    new Request(
                        `http://localhost/api/albums/search?q=${query}`,
                    ),
                ),
            ),
        ),
    ];
    const states = async (query: string) =>
        (await search(query)).map(({ cacheState, incomplete }) => [
            cacheState,
            incomplete ?? false,
        ]);
    assert.deepEqual(await states('radio'), [
        ['live', true],
        ['live', true],
    ]);
    t.mock.timers.enable({
        apis: ['Date'],
        now: Date.now() + 23 * 60 * 60 * 1000,
    });
    assert.deepEqual(await states('radio'), [
        ['fresh', true],
        ['fresh', true],
    ]);
    assert.equal(requests.length, 2);
    t.mock.timers.reset();

    lost = [];
    assert.deepEqual(await states('head'), [
        ['live', false],
        ['live', false],
    ]);
});

test('a search page saved before pages said whether they lost an item still loads', async (t) => {
    await withCatalog(t, () => {
        throw new Error('The saved pages need no request.');
    });
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const save = (kind: string, query: object, page: object) =>
            orm.em.getConnection().execute(
                `insert into catalog_search_cache
                    (id, kind, query_hash, offset, page, completed_at)
                    values (?, ?, ?, 0, ?, ?)`,
                [
                    `${kind}:${hash(query)}:0`,
                    kind,
                    hash(query),
                    JSON.stringify(page),
                    new Date().toISOString(),
                ],
            );
        const hash = (query: object) =>
            createHash('sha256').update(JSON.stringify(query)).digest('hex');
        await save(
            'artist',
            { query: 'old' },
            {
                artists: [
                    {
                        id: artistId,
                        name: 'Radiohead',
                        disambiguation: null,
                        type: null,
                        country: null,
                    },
                ],
                nextOffset: null,
            },
        );
        await save(
            'album',
            { query: 'old', artist: '', album: '' },
            {
                albums: [
                    {
                        id: albumId,
                        title: 'Kid A',
                        artist: 'Radiohead',
                        year: '2000',
                    },
                ],
                nextOffset: null,
            },
        );
    } finally {
        await orm.close();
    }
    const artists = readArtistPage(
        await json(
            await searchArtists(
                new Request('http://localhost/api/artists/search?q=old'),
            ),
        ),
    );
    const albums = readAlbumPage(
        await json(
            await searchAlbums(
                new Request('http://localhost/api/albums/search?q=old'),
            ),
        ),
    );
    assert.deepEqual(
        [artists.cacheState, artists.artists.length, artists.incomplete],
        ['fresh', 1, undefined],
    );
    assert.deepEqual(
        [albums.cacheState, albums.albums.length, albums.incomplete],
        ['fresh', 1, undefined],
    );
});

test('a discography page says that it lost an Album', async (t) => {
    let lost: null[] = [null];
    await withCatalog(t, (url) =>
        url.pathname === '/release-group'
            ? {
                  'release-group-count': 1 + lost.length,
                  'release-groups': [albumGroup, ...lost],
              }
            : {
                  'release-count': 1,
                  releases: [
                      {
                          status: 'Official',
                          'release-group': { id: albumId },
                      },
                  ],
              },
    );
    const incomplete = async () => {
        const page = await json(
            await browseDiscography(
                new Request(`http://localhost/api/artists/${artistId}/albums`),
                { params: Promise.resolve({ id: artistId }) },
            ),
        );
        assert.equal(page.nextOffset, null);
        return page.incomplete;
    };
    assert.equal(await incomplete(), true);
    lost = [];
    assert.equal(await incomplete(), false);
});
