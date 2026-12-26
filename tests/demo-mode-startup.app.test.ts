import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { z } from 'zod';

const collectionAlbumSchema = z
    .object({
        id: z.uuid(),
        title: z.string(),
        artist: z.string(),
    })
    .passthrough();
const collectionResponseSchema = z.array(collectionAlbumSchema);

async function availablePort() {
    const server = createServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const port = address.port;
    await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
    );
    return port;
}

test(
    'demo mode starts and serves seeded Library/Wishlist counts',
    { timeout: 120_000 },
    async () => {
        const port = await availablePort();
        const url = `http://127.0.0.1:${port}`;
        const child = spawn(process.execPath, ['scripts/demo-mode.mjs'], {
            windowsHide: true,
            cwd: process.cwd(),
            env: {
                ...process.env,
                PORT: String(port),
                NEXT_TELEMETRY_DISABLED: '1',
                DISCFOLIO_NEXT_DIST_DIR: 'demo-startup',
                DISCFOLIO_DEMO_ARTWORK_DIR: join(
                    tmpdir(),
                    'discfolio-no-demo-artwork',
                ),
                DISCFOLIO_DEMO_ARTWORK_DOWNLOAD: '0',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let output = '';
        child.stdout.on('data', (data: Buffer) => {
            output += data.toString();
        });
        child.stderr.on('data', (data: Buffer) => {
            output += data.toString();
        });
        try {
            const deadline = Date.now() + 90_000;
            while (Date.now() < deadline) {
                if (child.exitCode !== null)
                    throw new Error(
                        `Demo mode exited early (${child.exitCode}): ${output}`,
                    );
                const ready = await fetch(`${url}/demo`).then(
                    (response) => response.ok,
                    () => false,
                );
                if (ready) break;
                await new Promise((resolve) => setTimeout(resolve, 250));
            }
            if (Date.now() >= deadline)
                throw new Error(`Demo mode did not become ready: ${output}`);
            const library = collectionResponseSchema.parse(
                await fetch(`${url}/api/library`).then((response) =>
                    response.json(),
                ),
            );
            const wishlist = collectionResponseSchema.parse(
                await fetch(`${url}/api/wishlist`).then((response) =>
                    response.json(),
                ),
            );
            assert.equal(library.length, 100);
            assert.equal(wishlist.length, 50);

            const representativeReleaseArtwork = await fetch(
                `${url}/api/releases/8a503784-648b-4638-98f6-6d3ba624d198/artwork`,
            );
            assert.equal(representativeReleaseArtwork.status, 404);
            assert.equal(
                representativeReleaseArtwork.headers.get('cache-control'),
                'no-store',
            );

            const missingReleaseArtwork = await fetch(
                `${url}/api/releases/ee45da69-b883-3949-9027-4052b9da0218/artwork`,
            );
            assert.equal(missingReleaseArtwork.status, 404);
            assert.equal(
                missingReleaseArtwork.headers.get('cache-control'),
                'no-store',
            );
        } finally {
            if (child.exitCode === null && child.signalCode === null)
                child.kill('SIGTERM');
            await once(child, 'exit').catch(() => undefined);
        }
    },
);
