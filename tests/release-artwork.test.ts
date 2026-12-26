import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { GET } from '@/app/api/releases/[id]/artwork/route';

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
        const base = `http://localhost/api/releases/${releaseId}/artwork`;
        // The revision is a hash of the image bytes.
        const revision = createHash('sha256').update(image).digest('hex');
        const redirect = await GET(new Request(base), context);
        assert.equal(redirect.status, 307);
        assert.equal(redirect.headers.get('cache-control'), 'no-store');
        assert.equal(
            redirect.headers.get('location'),
            `/api/releases/${releaseId}/artwork?v=${revision}`,
        );
        const found = await GET(new Request(`${base}?v=${revision}`), context);
        assert.equal(found.status, 200);
        assert.deepEqual(Buffer.from(await found.arrayBuffer()), image);
        assert.equal(found.headers.get('content-type'), 'image/png');
        assert.equal(
            found.headers.get('cache-control'),
            'public, max-age=604800, immutable',
        );
        // The redirect's follow-up reuses the image it was hashed from.
        assert.deepEqual(paths, [`/release/${releaseId}/front-250`]);

        const stale = await GET(
            new Request(`${base}?v=${'0'.repeat(64)}`),
            context,
        );
        assert.equal(stale.status, 307);
        assert.equal(stale.headers.get('cache-control'), 'no-store');
        assert.equal(
            stale.headers.get('location'),
            `/api/releases/${releaseId}/artwork?v=${revision}`,
        );
        assert.equal(
            (await GET(new Request(`${base}?v=nope`), context)).status,
            400,
        );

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
        const missing = await GET(
            new Request(`${base}?v=${revision}`),
            context,
        );
        assert.equal(missing.status, 404);
        assert.equal(missing.headers.get('cache-control'), 'no-store');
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
        const failed = await GET(new Request(`${base}?v=${revision}`), context);
        assert.equal(failed.status, 503);
        assert.equal(failed.headers.get('cache-control'), 'no-store');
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
