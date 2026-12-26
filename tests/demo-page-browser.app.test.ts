import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

test(
    'every demo page link opens its view, as a card with title and description',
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
                DISCFOLIO_NEXT_DIST_DIR: 'demo-page',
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
            await page.goto(`${base}/demo`);
            const sections = page.getByRole('region');
            assert.deepEqual(
                await sections.getByRole('heading').allTextContents(),
                [
                    'Collection views',
                    'Search and artist views',
                    'Developer tools',
                ],
            );
            const cards = page.locator('main li:has(a)');
            const hrefs = await cards
                .locator('a')
                .evaluateAll((links) =>
                    links.map((link) => link.getAttribute('href')),
                );
            assert.equal(hrefs.length, 10);
            assert.ok(hrefs.includes('/'));
            assert.ok(hrefs.includes('/wishlist'));
            assert.ok(hrefs.includes('/gallery'));
            assert.ok(hrefs.includes('/search?q=RAYE'));
            assert.ok(hrefs.includes('/search?q=Tom%20Misch'));
            assert.equal(
                hrefs.filter((h) => h?.startsWith('/albums/')).length,
                4,
            );
            assert.equal(
                hrefs.filter((h) => h?.startsWith('/artists/')).length,
                1,
            );
            // Each card has a title link and a separate description.
            for (const card of await cards.all()) {
                const link = card.locator('a').first();
                const title = (await link.innerText()).trim();
                const description = card.locator('p');
                assert.equal(await description.count(), 1, title);
                assert.ok((await description.innerText()).trim().length > 10);
            }
            for (const href of hrefs) {
                const response = await page.goto(`${base}${href}`);
                assert.ok(response?.ok(), String(href));
            }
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
