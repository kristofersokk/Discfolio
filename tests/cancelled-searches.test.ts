import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { after, before, beforeEach, mock, test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as searchAlbumRoute } from '@/app/api/albums/search/route';
import { GET as searchArtistRoute } from '@/app/api/artists/search/route';
import { CatalogError } from '@/catalog/catalog-error';
import { searchAlbums } from '@/catalog/musicbrainz-albums';
import { searchArtists } from '@/catalog/musicbrainz-artists';
import { createDatabaseConfig } from '@/db/config';

const directory = mkdtempSync(
    join(process.cwd(), '.scratch', 'cancelled-searches-'),
);
const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;

/** The searches that reached the stand-in for MusicBrainz, in order. */
let received: { search: string; at: number }[] = [];
/** The answer to a search for "held", which the test gives. */
let held = Promise.withResolvers<ServerResponse>();
const errors = mock.method(console, 'error', () => {});

const catalog = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const word = /:(\w+)\*/u.exec(url.searchParams.get('query') ?? '')?.[1];
    received.push({ search: `${url.pathname} ${word}`, at: Date.now() });
    response.setHeader('Content-Type', 'application/json');
    if (word === 'held') held.resolve(response);
    else answer(response);
});

function answer(response: ServerResponse): void {
    response.end(
        JSON.stringify({ count: 0, artists: [], 'release-groups': [] }),
    );
}

function input(query: string) {
    return { query, artist: '', album: '', offset: 0 };
}

function searches(): string[] {
    return received.map(({ search }) => search);
}

before(async () => {
    catalog.listen(0, '127.0.0.1');
    await once(catalog, 'listening');
    const address = catalog.address();
    assert.ok(address && typeof address !== 'string');
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    const orm = await MikroORM.init(createDatabaseConfig(directory));
    try {
        await orm.migrator.up();
    } finally {
        await orm.close();
    }
});

beforeEach(() => {
    received = [];
    held = Promise.withResolvers<ServerResponse>();
    errors.mock.resetCalls();
});

after(async () => {
    if (previousCatalog === undefined)
        delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
    else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
    if (previousDirectory === undefined)
        delete process.env.DISCFOLIO_CONFIG_DIR;
    else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
    catalog.close();
    await once(catalog, 'close');
    rmSync(directory, { recursive: true, force: true });
});

test('a new search is the next request when the searches waiting before it were cancelled', async () => {
    const running = searchArtists(input('held'));
    const answerHeld = await held.promise;
    // Each call takes its place in the queue before it returns.
    const controller = new AbortController();
    const cancelled = [
        searchArtists(input('given'), controller.signal),
        searchAlbums(input('up'), controller.signal),
    ];
    const next = searchAlbums(input('next'), new AbortController().signal);
    controller.abort();
    const settled = Promise.allSettled(cancelled);
    answer(answerHeld);

    await running;
    await next;
    assert.deepEqual(searches(), ['/artist held', '/release-group next']);
    assert.ok(received[1]!.at - received[0]!.at >= 950);
    for (const result of await settled) {
        assert.equal(result.status, 'rejected');
        assert.ok(result.reason instanceof CatalogError);
    }
    assert.equal(errors.mock.callCount(), 0);
});

for (const { kind, path, route } of [
    { kind: 'Artist', path: '/artist', route: searchArtistRoute },
    { kind: 'Album', path: '/release-group', route: searchAlbumRoute },
]) {
    const search = (query: string, signal?: AbortSignal) =>
        route(
            new Request(
                `http://localhost/search?q=${query}`,
                signal ? { signal } : {},
            ),
        );

    test(`a cancelled ${kind} search is saved when it was sent and dropped when it was not`, async () => {
        const controller = new AbortController();
        const sent = search('held', controller.signal);
        const answerHeld = await held.promise;
        const waiting = search('waiting', controller.signal);
        controller.abort();
        answer(answerHeld);

        assert.equal((await sent).status, 200);
        assert.equal((await waiting).status, 499);
        const saved = await (await search('held')).json();
        assert.equal(saved.cacheState, 'fresh');
        assert.deepEqual(searches(), [`${path} held`]);
        assert.equal(errors.mock.callCount(), 0);
    });
}

test('a cancelled search that gets a busy answer is not tried again', async () => {
    const controller = new AbortController();
    const sent = searchAlbumRoute(
        new Request('http://localhost/search?q=held&refresh=1', {
            signal: controller.signal,
        }),
    );
    const answerHeld = await held.promise;
    const next = searchArtists(input('next'));
    controller.abort();
    answerHeld.writeHead(503).end('{}');

    await sent;
    await next;
    assert.deepEqual(searches(), ['/release-group held', '/artist next']);
    assert.ok(received[1]!.at - received[0]!.at >= 950);
    assert.equal(errors.mock.callCount(), 0);
});
