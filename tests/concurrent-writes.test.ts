import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { queueWrite } from '@/db/write-queue';
import { refreshArtwork } from '@/library/artwork';
import { listEditions, renameEdition } from '@/library/editions';
import { refreshSavedAlbum } from '@/library/refresh';
import { discoverReleasePage } from '@/library/release-discovery';
import { saveEditionSelections } from '@/library/selections';
import { madeFrom } from './support/made-from.ts';

// Every write opens its own connection, as each request in the app does, so
// two that start in the same tick meet in the database.

const PNG = Buffer.from('iVBORw0KGgo=', 'base64');

mkdirSync('.scratch', { recursive: true });
const directory = mkdtempSync(join(process.cwd(), '.scratch', 'concurrent-'));
const config = createDatabaseConfig(directory);
const orm = await MikroORM.init({
    ...config,
    migrations: { ...config.migrations, snapshot: false },
});
await orm.migrator.up();

let paths: string[] = [];
let cover = PNG;
let coverStatus = 200;
let beforeResponse = async (): Promise<void> => {};
/** Answers for the catalog, and under `/release/` paths for the artwork. */
const services = createServer((request, response) => {
    void (async () => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        paths.push(url.pathname);
        await beforeResponse();
        if (url.pathname.endsWith('/front-250')) {
            response.statusCode = coverStatus;
            response.setHeader('Content-Type', 'image/png');
            response.end(cover);
            return;
        }
        response.setHeader('Content-Type', 'application/json');
        response.end(
            JSON.stringify(
                url.pathname.startsWith('/release-group/')
                    ? {
                          id: url.pathname.split('/')[2],
                          title: 'Album',
                          'primary-type': 'Album',
                          'artist-credit': [
                              {
                                  name: 'Artist',
                                  artist: {
                                      id: '00000000-0000-4000-8000-0000000000a1',
                                      name: 'Artist',
                                  },
                              },
                          ],
                      }
                    : { 'release-count': 0, releases: [] },
            ),
        );
    })();
});
services.listen(0, '127.0.0.1');
await once(services, 'listening');
const address = services.address();
assert.ok(address && typeof address !== 'string');
const previous = { ...process.env };
process.env.DISCFOLIO_CONFIG_DIR = directory;
process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
process.env.DISCFOLIO_ARTWORK_URL = `http://127.0.0.1:${address.port}/`;

after(async () => {
    for (const name of [
        'DISCFOLIO_CONFIG_DIR',
        'DISCFOLIO_MUSICBRAINZ_URL',
        'DISCFOLIO_ARTWORK_URL',
    ])
        if (previous[name] === undefined) delete process.env[name];
        else process.env[name] = previous[name];
    services.close();
    await orm.close();
    rmSync(directory, { recursive: true, force: true });
});

let ids = 0;
function newId(): string {
    ids += 1;
    return `00000000-0000-4000-8000-${String(ids).padStart(12, '0')}`;
}

/** Stores an Album with one collector-made Edition, shown without Releases. */
async function storedAlbum(): Promise<{ id: string; editionId: string }> {
    const album = { id: newId(), editionId: newId() };
    const connection = orm.em.getConnection();
    await connection.execute(
        "insert into saved_albums (id, title, artist, credits) values (?, 'Album', 'Artist', '[]')",
        [album.id],
    );
    await connection.execute(
        "insert into editions (id, album_id, kind, name) values (?, ?, 'collector', 'Tour edition')",
        [album.editionId, album.id],
    );
    return album;
}

async function save(): Promise<void> {
    const { id, editionId } = await storedAlbum();
    return saveTo(id, editionId);
}

async function saveTo(id: string, editionId: string): Promise<void> {
    await saveEditionSelections(id, {
        list: 'library',
        madeFrom: await madeFrom(id),
        confirmedCopyIds: [],
        removeReleaseIds: [],
        selections: [
            {
                editionId,
                formats: ['cd'],
                releaseIds: [],
                removeWishReleaseIds: [],
            },
        ],
    });
    assert.equal(
        await count('copies where album_id = ?', id),
        1,
        'the Copy is stored',
    );
}

async function count(rows: string, id: string): Promise<number> {
    const [row] = await orm.em
        .getConnection()
        .execute<{ total: number }[]>(`select count(*) as total from ${rows}`, [
            id,
        ]);
    return Number(row?.total);
}

type Album = Awaited<ReturnType<typeof storedAlbum>>;
const writes = {
    save: ({ id, editionId }: Album) => saveTo(id, editionId),
    rename: async ({ id, editionId }: Album) => {
        await renameEdition(id, editionId, 'My edition');
        assert.equal(
            await count(
                "editions where name = 'My edition' and id = ?",
                editionId,
            ),
            1,
        );
    },
    discovery: async ({ id }: Album) => {
        await discoverReleasePage(id, 0, null);
        assert.equal(
            await count(
                'release_discovery where completed_at is not null and album_id = ?',
                id,
            ),
            1,
        );
    },
    refresh: async ({ id }: Album) => {
        const { next } = await refreshSavedAlbum(id);
        assert.equal(next?.phase, 'album-artwork');
    },
};

for (const [first, second] of [
    ['save', 'save'],
    ['rename', 'save'],
    ['save', 'rename'],
    ['discovery', 'save'],
    ['save', 'discovery'],
    ['refresh', 'save'],
    ['save', 'refresh'],
] as const)
    test(`a ${first} and a ${second} started together both succeed`, async () => {
        const albums = [await storedAlbum(), await storedAlbum()] as const;
        const results = await Promise.allSettled([
            writes[first](albums[0]),
            writes[second](albums[1]),
        ]);
        assert.deepEqual(
            results.map((result) =>
                result.status === 'rejected'
                    ? String(result.reason)
                    : 'succeeded',
            ),
            ['succeeded', 'succeeded'],
        );
    });

test('another write succeeds while a discovery or refresh waits for the network', async () => {
    const { id } = await storedAlbum();
    paths = [];
    // Never answered if the request were made inside a queued write.
    beforeResponse = save;
    try {
        await discoverReleasePage(id, 0, null);
        const { next } = await refreshSavedAlbum(id);
        assert.ok(next);
        const artwork = await refreshArtwork(id, null, next.token);
        assert.equal(artwork.failed, false);
        assert.deepEqual(
            new Set(paths),
            new Set([
                '/release',
                `/release-group/${id}`,
                `/release-group/${id}/front-250`,
            ]),
        );
    } finally {
        beforeResponse = async () => {};
    }
});

async function storedCover(id: string) {
    const [row] = await orm.em
        .getConnection()
        .execute<{ data: string }[]>(
            'select data from cached_artwork where source = ?',
            [`group:${id}`],
        );
    return row?.data;
}

/** Refreshes the Album and then its cover. */
async function refreshWithCover(id: string) {
    const { next } = await refreshSavedAlbum(id);
    assert.ok(next?.phase === 'album-artwork');
    return refreshSavedAlbum(id, next);
}

test('a refresh succeeds without a cover at its source, and keeps a stored one', async () => {
    const { id } = await storedAlbum();
    try {
        for (const stored of [undefined, PNG.toString('base64')]) {
            coverStatus = 404;
            const missing = await refreshWithCover(id);
            assert.equal(missing.incomplete, false);
            assert.equal(missing.retryable, false);
            assert.equal(await storedCover(id), stored);

            coverStatus = 503;
            const failed = await refreshWithCover(id);
            assert.equal(failed.incomplete, true);
            assert.equal(failed.retryable, true);
            assert.equal(await storedCover(id), stored);

            coverStatus = 200;
            await refreshWithCover(id);
        }
    } finally {
        coverStatus = 200;
    }
});

test('a refresh keeps a good cover when the download has broken bytes', async () => {
    const { id } = await storedAlbum();
    const { next } = await refreshSavedAlbum(id);
    assert.ok(next);
    assert.equal((await refreshArtwork(id, null, next.token)).failed, false);
    assert.equal(await storedCover(id), PNG.toString('base64'));
    cover = Buffer.from('<html>Not an image</html>');
    try {
        assert.equal((await refreshArtwork(id, null, next.token)).failed, true);
        assert.equal(await storedCover(id), PNG.toString('base64'));
    } finally {
        cover = PNG;
    }
});

test(
    'a read that opens the database inside a write is refused, and later writes run',
    { timeout: 3000 },
    async () => {
        const { id } = await storedAlbum();
        await assert.rejects(
            queueWrite(orm, () => listEditions(id)),
            /opened inside a queued write/,
        );
        await save();
    },
);
