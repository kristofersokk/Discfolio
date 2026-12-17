import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { GET } from '../src/app/api/releases/[id]/artwork/route.ts';

test('exact Release artwork distinguishes missing covers from retrieval failures', async () => {
    const releaseId = '00000000-0000-4000-8000-000000000001';
    const image = Buffer.from('release-front-cover');
    let mode: 'found' | 'missing' | 'failed' = 'found';
    const paths: string[] = [];
    const server = createServer((request, response) => {
        paths.push(request.url ?? '');
        if (mode === 'missing') {
            response.writeHead(404).end();
            return;
        }
        if (mode === 'failed') {
            response.writeHead(503).end();
            return;
        }
        response.writeHead(200, { 'Content-Type': 'image/png' }).end(image);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const previous = process.env.DISCFOLIO_ARTWORK_URL;
    process.env.DISCFOLIO_ARTWORK_URL = `http://127.0.0.1:${address.port}/`;
    const context = { params: Promise.resolve({ id: releaseId }) };
    try {
        const found = await GET(
            new Request(`http://localhost/api/releases/${releaseId}/artwork`),
            context,
        );
        assert.equal(found.status, 200);
        assert.deepEqual(Buffer.from(await found.arrayBuffer()), image);
        assert.equal(found.headers.get('content-type'), 'image/png');
        assert.deepEqual(paths, [`/release/${releaseId}/front-250`]);

        mode = 'missing';
        assert.equal(
            (
                await GET(
                    new Request(
                        `http://localhost/api/releases/${releaseId}/artwork`,
                    ),
                    context,
                )
            ).status,
            404,
        );
        mode = 'failed';
        assert.equal(
            (
                await GET(
                    new Request(
                        `http://localhost/api/releases/${releaseId}/artwork`,
                    ),
                    context,
                )
            ).status,
            503,
        );
        assert.equal(
            (
                await GET(
                    new Request(
                        'http://localhost/api/releases/not-a-uuid/artwork',
                    ),
                    { params: Promise.resolve({ id: 'not-a-uuid' }) },
                )
            ).status,
            400,
        );
    } finally {
        if (previous === undefined) delete process.env.DISCFOLIO_ARTWORK_URL;
        else process.env.DISCFOLIO_ARTWORK_URL = previous;
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
