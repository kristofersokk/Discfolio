import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

test(
    'searching the demo for a seeded Album artist lists their Album',
    { timeout: 180_000 },
    async () => {
        const server = createServer();
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const port = address.port;
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        const base = `http://127.0.0.1:${port}`;
        const child = spawn(process.execPath, ['scripts/demo-mode.mjs'], {
            windowsHide: true,
            cwd: process.cwd(),
            env: {
                ...process.env,
                PORT: String(port),
                NEXT_TELEMETRY_DISABLED: '1',
                DISCFOLIO_NEXT_DIST_DIR: 'demo-search',
                DISCFOLIO_DEMO_ARTWORK_DIR: join(
                    tmpdir(),
                    'discfolio-no-demo-artwork',
                ),
                DISCFOLIO_DEMO_ARTWORK_DOWNLOAD: '0',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let logs = '';
        child.stdout.on('data', (data: Buffer) => {
            logs += data.toString();
        });
        child.stderr.on('data', (data: Buffer) => {
            logs += data.toString();
        });
        let browser;
        try {
            const deadline = Date.now() + 90_000;
            while (true) {
                if (child.exitCode !== null) throw new Error(logs);
                const ready = await fetch(`${base}/demo`).then(
                    (response) => response.ok,
                    () => false,
                );
                if (ready) break;
                if (Date.now() > deadline)
                    throw new Error(`Demo did not start: ${logs}`);
                await new Promise((resolve) => setTimeout(resolve, 250));
            }
            browser = await chromium.launch();
            const page = await browser.newPage();
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            await page.goto(`${base}/search`);
            await page.getByPlaceholder('e.g. radio kid').fill('Tom Misch');
            const albums = page.getByRole('list', { name: 'Album results' });
            await albums
                .getByRole('link', { name: /Full Circle/u })
                .first()
                .waitFor({ timeout: 20_000 });
        } catch (error) {
            throw new Error(`${String(error)}\n${logs}`, { cause: error });
        } finally {
            await browser?.close();
            if (child.exitCode === null && child.signalCode === null)
                child.kill('SIGTERM');
            await once(child, 'exit').catch(() => undefined);
        }
    },
);
