import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as getAlbums } from '@/app/api/artists/[id]/albums/route';
import { GET as getArtist } from '@/app/api/artists/[id]/route';
import { createDatabaseConfig, getDatabasePath } from '@/db/config';

type Json = Record<string, unknown>;
type Group = { id: string; title: string; status?: string } | null;

const DAY = 24 * 60 * 60 * 1000;
const id = (number: number) =>
    `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const artistId = id(90);
const context = (artist = artistId) => ({
    params: Promise.resolve({ id: artist }),
});

/**
 * Serves an Artist and discography pages of `pageSize` as MusicBrainz, with a
 * fresh database. Change the returned `catalog` to change the answers.
 */
async function withCatalog(t: TestContext) {
    t.mock.method(console, 'warn', () => undefined);
    t.mock.method(console, 'error', () => undefined);
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'stored-discography-'),
    );
    const catalog = {
        name: 'Radiohead',
        groups: [
            { id: id(1), title: 'First' },
            { id: id(2), title: 'Second' },
            { id: id(3), title: 'Third' },
        ] as Group[],
        pageSize: 2,
        failAt: null as number | null,
        requests: [] as string[],
    };
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        catalog.requests.push(`${url.pathname}${url.search}`);
        response.setHeader('Content-Type', 'application/json');
        const answer = (value: unknown) => response.end(JSON.stringify(value));
        const offset = Number(url.searchParams.get('offset'));
        if (url.pathname.startsWith('/artist/'))
            return answer({
                id: url.pathname.slice('/artist/'.length),
                name: catalog.name,
                country: 'GB',
                type: 'Group',
            });
        if (url.pathname === '/release-group') {
            if (catalog.failAt === offset)
                return response.writeHead(500).end('{}');
            return answer({
                'release-group-count': catalog.groups.length,
                'release-groups': catalog.groups
                    .slice(offset, offset + catalog.pageSize)
                    .map(
                        (group) =>
                            group && {
                                id: group.id,
                                title: group.title,
                                'primary-type': 'Album',
                                'first-release-date': '2000',
                                'artist-credit': [
                                    {
                                        artist: {
                                            id: artistId,
                                            name: 'Radiohead',
                                        },
                                    },
                                ],
                            },
                    ),
            });
        }
        if (url.searchParams.has('artist'))
            return answer({ 'release-count': 0, releases: [] });
        const group = catalog.groups.find(
            (value) => value?.id === url.searchParams.get('release-group'),
        );
        return answer({
            'release-count': 1,
            releases: [{ status: group?.status ?? 'Official' }],
        });
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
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
            server.close((error) => (error ? reject(error) : resolve())),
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
    return {
        catalog,
        /** Runs SQL on the database of this test. */
        execute: (sql: string) => {
            const database = new DatabaseSync(getDatabasePath(directory));
            try {
                database.exec(sql);
            } finally {
                database.close();
            }
        },
    };
}

async function json(response: Response): Promise<Json> {
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
}

const open = async (refresh = false) =>
    json(
        await getArtist(
            new Request(
                `http://localhost/api/artists/${artistId}${refresh ? '?refresh=1' : ''}`,
            ),
            context(),
        ),
    );

const requestPage = (offset: number, load?: unknown, artist = artistId) =>
    getAlbums(
        new Request(
            `http://localhost/api/artists/${artist}/albums?offset=${offset}${
                load === undefined ? '' : `&load=${String(load)}`
            }`,
        ),
        context(artist),
    );

/** Loads the pages of a load that starts at an offset. */
async function loadPages(load: unknown, from = 0): Promise<Json[]> {
    const pages: Json[] = [];
    for (let offset: number | null = from; offset !== null;) {
        const page = await json(await requestPage(offset, load));
        pages.push(page);
        offset = page.nextOffset as number | null;
    }
    return pages;
}

const titles = (value: Json) =>
    ((value.discography as Json).albums as Json[]).map((album) => album.title);

test('a completely loaded discography is answered from the database, with the Artist', async (t) => {
    const { catalog } = await withCatalog(t);
    catalog.groups = [
        { id: id(1), title: 'First' },
        { id: id(2), title: 'Bootleg', status: 'Pseudo-Release' },
        null,
        { id: id(3), title: 'Third' },
    ];
    const first = await open();
    assert.equal(first.name, 'Radiohead');
    assert.equal(first.discography, undefined);
    const pages = await loadPages(first.load);
    // Nothing of the load is left in memory after a restart.
    globalThis.discfolioDiscographyLoads?.clear();

    catalog.requests.length = 0;
    const stored = await open();
    assert.deepEqual(catalog.requests, []);
    assert.equal(stored.load, undefined);
    assert.deepEqual(
        [stored.id, stored.name, stored.country, stored.type],
        [artistId, 'Radiohead', 'GB', 'Group'],
    );
    const { freshFor, ...discography } = stored.discography as Json;
    assert.deepEqual(discography, {
        albums: pages.flatMap((page) => page.albums),
        ineligibleIds: [id(2)],
        pseudoOnlyIds: [id(2)],
        lostAlbums: true,
    });
    assert.deepEqual(titles(stored), ['First', 'Third']);
    assert.ok((freshFor as number) > 6.9 * DAY);
    assert.ok((freshFor as number) <= 7 * DAY);
});

test('an unfinished load stores nothing until it is resumed and completed', async (t) => {
    const { catalog } = await withCatalog(t);
    const { load } = await open();
    await json(await requestPage(0, load));
    catalog.failAt = 2;
    assert.equal((await requestPage(2, load)).status, 502);
    assert.equal((await open()).discography, undefined);
    catalog.failAt = null;
    await loadPages(load, 2);
    assert.deepEqual(titles(await open()), ['First', 'Second', 'Third']);
});

test('a discography older than 7 days is still answered, and replaced once its update is complete', async (t) => {
    const { catalog } = await withCatalog(t);
    await loadPages((await open()).load);
    const now = Date.now();
    t.mock.method(Date, 'now', () => now + 7 * DAY + 60_000);
    catalog.requests.length = 0;
    catalog.name = 'Renamed';
    catalog.groups = [
        { id: id(4), title: 'New' },
        { id: id(1), title: 'First' },
        { id: id(3), title: 'Third' },
    ];
    const old = await open();
    assert.deepEqual(catalog.requests, []);
    assert.equal((old.discography as Json).freshFor, 0);

    const update = await open(true);
    assert.equal(update.name, 'Renamed');
    assert.equal(update.discography, undefined);
    await json(await requestPage(0, update.load));
    const during = await open();
    assert.equal(during.name, 'Radiohead');
    assert.deepEqual(titles(during), ['First', 'Second', 'Third']);

    await loadPages(update.load, 2);
    const updated = await open();
    assert.equal(updated.name, 'Renamed');
    assert.deepEqual(titles(updated), ['New', 'First', 'Third']);
    assert.equal((updated.discography as Json).freshFor, 7 * DAY);
});

test('a failed refresh keeps the stored discography', async (t) => {
    const { catalog } = await withCatalog(t);
    await loadPages((await open()).load);
    catalog.groups = [{ id: id(4), title: 'New' }, ...catalog.groups];
    const { load } = await open(true);
    await json(await requestPage(0, load));
    catalog.failAt = 2;
    assert.equal((await requestPage(2, load)).status, 502);
    assert.deepEqual(titles(await open()), ['First', 'Second', 'Third']);
});

test('two loads at the same time each store their own pages', async (t) => {
    const { catalog } = await withCatalog(t);
    const one = await open();
    const other = await open();
    assert.notEqual(one.load, other.load);
    await json(await requestPage(0, one.load));
    const before = catalog.groups;
    catalog.groups = [
        { id: id(4), title: 'New' },
        { id: id(5), title: 'Newer' },
        { id: id(3), title: 'Third' },
    ];
    await json(await requestPage(0, other.load));
    catalog.groups = before;
    await loadPages(one.load, 2);
    assert.deepEqual(titles(await open()), ['First', 'Second', 'Third']);
    await loadPages(other.load, 2);
    assert.deepEqual(titles(await open()), ['New', 'Newer', 'Third']);
});

for (const [change, changed] of [
    [
        'loses an Album',
        [
            { id: id(2), title: 'Second' },
            { id: id(3), title: 'Third' },
            { id: id(4), title: 'Fourth' },
        ],
    ],
    [
        'gets an Album',
        [
            { id: id(5), title: 'New' },
            { id: id(1), title: 'First' },
            { id: id(2), title: 'Second' },
            { id: id(3), title: 'Third' },
            { id: id(4), title: 'Fourth' },
        ],
    ],
    // As many as before, and the second page repeats an Album.
    [
        'loses one Album and gets another',
        [
            { id: id(5), title: 'New' },
            { id: id(1), title: 'First' },
            { id: id(2), title: 'Second' },
            { id: id(4), title: 'Fourth' },
        ],
    ],
] as [string, Group[]][])
    test(`a discography that ${change} between two pages is not stored`, async (t) => {
        const { catalog } = await withCatalog(t);
        const before: Group[] = [
            { id: id(1), title: 'First' },
            { id: id(2), title: 'Second' },
            { id: id(3), title: 'Third' },
            { id: id(4), title: 'Fourth' },
        ];
        /** A load whose discography changes after its first page. */
        const loadWhileChanging = async (load: unknown) => {
            catalog.groups = before;
            const first = await json(await requestPage(0, load));
            assert.equal(first.changed, false);
            catalog.groups = changed;
            return (await loadPages(load, 2)).at(-1);
        };
        // The page shows what it got and learns that it is not complete.
        const last = await loadWhileChanging((await open()).load);
        assert.equal(last?.nextOffset, null);
        assert.equal(last.changed, true);
        const again = await open();
        assert.equal(again.discography, undefined);

        catalog.groups = before;
        const pages = await loadPages(again.load);
        assert.ok(pages.every((page) => page.changed === false));
        const titlesBefore = ['First', 'Second', 'Third', 'Fourth'];
        assert.deepEqual(titles(await open()), titlesBefore);
        // An update that meets a change keeps the stored one.
        await loadWhileChanging((await open(true)).load);
        assert.deepEqual(titles(await open()), titlesBefore);
    });

test('a load that began earlier and ends later does not replace a newer discography', async (t) => {
    const { catalog } = await withCatalog(t);
    const earlier = await open();
    await json(await requestPage(0, earlier.load));
    const before = catalog.groups;
    const later = await open();
    catalog.groups = [
        { id: id(4), title: 'New' },
        { id: id(5), title: 'Newer' },
        { id: id(3), title: 'Third' },
    ];
    await loadPages(later.load);
    catalog.groups = before;
    // Its visit still gets its pages.
    const [last] = await loadPages(earlier.load, 2);
    assert.equal(last?.nextOffset, null);
    assert.deepEqual(titles(await open()), ['New', 'Newer', 'Third']);
    // One that begins after it replaces it as usual.
    await loadPages((await open(true)).load);
    assert.deepEqual(titles(await open()), ['First', 'Second', 'Third']);
});

test('a load that is unknown or of another Artist is refused before MusicBrainz is asked', async (t) => {
    const { catalog } = await withCatalog(t);
    const { load } = await open();
    catalog.requests.length = 0;
    assert.equal((await requestPage(2, crypto.randomUUID())).status, 409);
    assert.equal((await requestPage(0, load, id(91))).status, 409);
    assert.deepEqual(catalog.requests, []);
});

test('pages without a load, or with a page missing, store nothing', async (t) => {
    await withCatalog(t);
    await loadPages(undefined);
    assert.equal((await open()).discography, undefined);
    const { load } = await open();
    await json(await requestPage(2, load));
    assert.equal((await open()).discography, undefined);
});

test('an Album known to have only Pseudo-Releases stays hidden while its status is unknown', async (t) => {
    const { catalog } = await withCatalog(t);
    catalog.groups = [
        { id: id(1), title: 'First' },
        { id: id(2), title: 'Pseudo', status: 'Pseudo-Release' },
    ];
    await loadPages((await open()).load);
    const hidden = async () => (await open()).discography as Json;
    assert.deepEqual((await hidden()).ineligibleIds, [id(2)]);
    catalog.groups[1] = { id: id(2), title: 'Pseudo', status: ' ' };
    await loadPages((await open(true)).load);
    assert.deepEqual((await hidden()).ineligibleIds, [id(2)]);
    catalog.groups[1] = { id: id(2), title: 'Pseudo', status: 'Official' };
    await loadPages((await open(true)).load);
    assert.deepEqual((await hidden()).ineligibleIds, []);
    assert.deepEqual((await hidden()).pseudoOnlyIds, []);
});

test('a discography whose eligibility could not be saved is not stored', async (t) => {
    const { execute } = await withCatalog(t);
    // Only a saved Album has its eligibility saved.
    execute(
        `insert into saved_albums (id, title, artist, credits) values ('${id(1)}', 'First', 'Radiohead', '[]')`,
    );
    const { load } = await open();
    execute('alter table saved_album_eligibility rename to moved');
    const [page] = await loadPages(load);
    assert.equal(page?.eligibilityError, true);
    execute('alter table moved rename to saved_album_eligibility');
    assert.equal((await open()).discography, undefined);
});

test('the page works without storage', async (t) => {
    const { execute } = await withCatalog(t);
    execute('drop table artist_discographies');
    const { load, name } = await open();
    assert.equal(name, 'Radiohead');
    const pages = await loadPages(load);
    assert.equal(pages.at(-1)?.nextOffset, null);
});
