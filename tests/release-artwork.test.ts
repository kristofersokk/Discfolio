import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as getAlbumCover } from '@/app/api/albums/[id]/artwork/route';
import { GET } from '@/app/api/releases/[id]/artwork/route';
import { createDatabaseConfig } from '@/db/config';
import { Migration001CreateSchema } from '@migrations/001-create-schema';

const releaseId = '00000000-0000-4000-8000-00000000000a';
const png = Buffer.from('iVBORw0KGgo=', 'base64');
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const image = Buffer.concat([png, Buffer.from('release-front-cover')]);
// The revision is a hash of the image bytes.
const revision = createHash('sha256').update(image).digest('hex');
const current = `/api/releases/${releaseId}/artwork?v=${revision}`;

type CoverArtArchive = {
    mode: 'found' | 'missing' | 'failed';
    paths: string[];
    /** The bytes of a found cover, always sent as a PNG. */
    body: Buffer;
    /** Runs while a cover is being downloaded, before it is answered. */
    duringDownload?: () => void;
};

/** Requests the Release's cover, with the `?v=` hash when one is given. */
function requestCover(hash?: string, id = releaseId) {
    const url = new URL(`http://localhost/api/releases/${id}/artwork`);
    if (hash) url.searchParams.set('v', hash);
    return GET(new Request(url), { params: Promise.resolve({ id }) });
}

/** Runs with an empty database and a mock Cover Art Archive. */
async function withArchive(run: (archive: CoverArtArchive) => Promise<void>) {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-release-artwork-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousArtwork = process.env.DISCFOLIO_ARTWORK_URL;
    const archive: CoverArtArchive = {
        mode: 'found',
        paths: [],
        body: image,
    };
    const server = createServer((request, response) => {
        archive.paths.push(request.url ?? '');
        archive.duringDownload?.();
        if (archive.mode === 'missing') response.writeHead(404).end();
        else if (archive.mode === 'failed') response.writeHead(503).end();
        else
            response
                .writeHead(200, { 'Content-Type': 'image/png' })
                .end(archive.body);
    });
    try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        process.env.DISCFOLIO_CONFIG_DIR = directory;
        process.env.DISCFOLIO_ARTWORK_URL = `http://127.0.0.1:${address.port}/`;
        const orm = await MikroORM.init({
            ...createDatabaseConfig(directory),
            migrations: {
                snapshot: false,
                migrationsList: [
                    {
                        name: '001-create-schema',
                        class: Migration001CreateSchema,
                    },
                ],
            },
        });
        try {
            await orm.migrator.up();
        } finally {
            await orm.close();
        }
        await run(archive);
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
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
}

/** Requests the Album's cover, whose Album has the ID of the Release. */
function requestAlbumCover(hash?: string) {
    const url = new URL(`http://localhost/api/albums/${releaseId}/artwork`);
    if (hash) url.searchParams.set('v', hash);
    return getAlbumCover(new Request(url), {
        params: Promise.resolve({ id: releaseId }),
    });
}

/** Both kinds of cover: the key it is stored under, and its request. */
const covers = [
    [`release:${releaseId}`, requestCover],
    [`group:${releaseId}`, requestAlbumCover],
] as const;

function withDatabase<T>(run: (database: DatabaseSync) => T): T {
    const database = new DatabaseSync(
        join(process.env.DISCFOLIO_CONFIG_DIR!, 'discfolio.sqlite'),
    );
    try {
        return run(database);
    } finally {
        database.close();
    }
}

/** Stores the bytes as a PNG cover, whatever they are. */
function store(source: string, bytes: Buffer) {
    withDatabase((database) =>
        database
            .prepare(
                'insert or replace into cached_artwork (source, content_type, data) values (?, ?, ?)',
            )
            .run(source, 'image/png', bytes.toString('base64')),
    );
}

/** The stored cover, or undefined when there is none. */
function storedCover(source: string) {
    const row = withDatabase((database) =>
        database
            .prepare(
                'select content_type, data from cached_artwork where source = ?',
            )
            .get(source),
    );
    return (
        row && {
            contentType: row.content_type,
            bytes: Buffer.from(String(row.data), 'base64'),
        }
    );
}

function hashOf(response: Response): string {
    assert.equal(response.status, 307);
    return new URL(
        response.headers.get('location')!,
        'http://localhost',
    ).searchParams.get('v')!;
}

function assertRedirect(response: Response) {
    assert.equal(response.status, 307);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('location'), current);
}

async function assertImage(response: Response) {
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), image);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.equal(
        response.headers.get('cache-control'),
        'public, max-age=604800, immutable',
    );
}

test('a Release cover fetched once is answered from storage, also while Cover Art Archive is down', () =>
    withArchive(async (archive) => {
        assertRedirect(await requestCover());
        assert.deepEqual(archive.paths, [`/release/${releaseId}/front-250`]);

        for (const mode of ['found', 'failed', 'missing'] as const) {
            archive.mode = mode;
            assertRedirect(await requestCover());
            await assertImage(await requestCover(revision));
            await assertImage(await requestCover(revision));
            // An ID in capitals names the same stored cover.
            const capitals = await requestCover(
                revision,
                releaseId.toUpperCase(),
            );
            await assertImage(capitals);
            // A stale hash redirects to the current one.
            assertRedirect(await requestCover('0'.repeat(64)));
        }
        assert.equal(archive.paths.length, 1);
    }));

test('a Release cover first requested with its hash is stored', () =>
    withArchive(async (archive) => {
        await assertImage(await requestCover(revision));
        archive.mode = 'failed';
        await assertImage(await requestCover(revision));
        assert.equal(archive.paths.length, 1);
    }));

test('a cover that a refresh stores during a first download is kept and answered', () =>
    withArchive(async (archive) => {
        const newer = Buffer.concat([png, Buffer.from('newer-front-cover')]);
        const newerRevision = createHash('sha256').update(newer).digest('hex');
        for (const [source, request] of covers) {
            archive.duringDownload = () => store(source, newer);
            // The first request downloads the older cover, the second reads
            // the stored one.
            for (let count = 0; count < 2; count += 1) {
                assert.equal(hashOf(await request()), newerRevision, source);
            }
        }
        assert.equal(archive.paths.length, 2);
    }));

test('missing and failed Release covers stay distinct and are not stored', () =>
    withArchive(async (archive) => {
        for (const [mode, status] of [
            ['missing', 404],
            ['failed', 503],
        ] as const) {
            archive.mode = mode;
            for (const hash of [undefined, revision]) {
                const response = await requestCover(hash);
                assert.equal(response.status, status);
                assert.equal(response.headers.get('cache-control'), 'no-store');
            }
        }
        assert.equal(archive.paths.length, 4);
        archive.mode = 'found';
        assertRedirect(await requestCover());
        assert.equal(archive.paths.length, 5);
    }));

test('a downloaded cover with broken bytes is a failed load and is not stored', () =>
    withArchive(async (archive) => {
        for (const [source, request] of covers)
            for (const body of [
                Buffer.from('<html>Not an image</html>'),
                Buffer.alloc(0),
                Buffer.concat([Buffer.from([0]), image]),
            ]) {
                archive.body = body;
                assert.equal((await request()).status, 503, source);
                assert.equal(storedCover(source), undefined, source);
            }
    }));

test('a cover of another type than its content type says is stored with the type of its bytes', () =>
    withArchive(async (archive) => {
        archive.body = jpeg;
        for (const [source, request] of covers) {
            const response = await request(hashOf(await request()));
            assert.equal(response.status, 200);
            assert.equal(response.headers.get('content-type'), 'image/jpeg');
            assert.deepEqual(storedCover(source), {
                contentType: 'image/jpeg',
                bytes: jpeg,
            });
        }
    }));

test('a stored cover with broken bytes is replaced by a good download', () =>
    withArchive(async (archive) => {
        const broken = Buffer.from('broken');
        const brokenHash = createHash('sha256').update(broken).digest('hex');
        for (const [source, request] of covers)
            for (const hash of [undefined, brokenHash]) {
                store(source, broken);
                for (const [mode, status] of [
                    ['failed', 503],
                    ['missing', 404],
                ] as const) {
                    archive.mode = mode;
                    assert.equal((await request(hash)).status, status, source);
                }
                archive.mode = 'found';
                assert.equal(hashOf(await request(hash)), revision, source);
                assert.deepEqual(storedCover(source)?.bytes, image, source);
            }
    }));

test('a stored cover with the wrong type is answered with the type of its bytes', () =>
    withArchive(async (archive) => {
        for (const [source, request] of covers) {
            store(source, jpeg);
            const response = await request(hashOf(await request()));
            assert.equal(response.headers.get('content-type'), 'image/jpeg');
        }
        assert.equal(archive.paths.length, 0);
    }));

test('Release artwork requests reject an invalid Release ID and hash', async () => {
    assert.equal((await requestCover(undefined, 'not-a-uuid')).status, 400);
    assert.equal((await requestCover('nope')).status, 400);
});
