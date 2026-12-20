import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';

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
            cwd: process.cwd(),
            env: {
                ...process.env,
                PORT: String(port),
                NEXT_TELEMETRY_DISABLED: '1',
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
            const library = (await fetch(`${url}/api/library`).then(
                (response) => response.json(),
            )) as unknown[];
            const wishlist = (await fetch(`${url}/api/wishlist`).then(
                (response) => response.json(),
            )) as unknown[];
            assert.equal(library.length, 100);
            assert.equal(wishlist.length, 50);
        } finally {
            if (child.exitCode === null && child.signalCode === null)
                child.kill('SIGTERM');
            await once(child, 'exit').catch(() => undefined);
        }
    },
);
