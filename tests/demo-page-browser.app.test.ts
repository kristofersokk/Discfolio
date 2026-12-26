import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { demoPageArtistIds } from '@/demo-mode/fixtures';
import { waitForServer } from './support/wait-for-server.ts';

/** What the demo's downloader stores for an Artist image it verified. */
const storedImage = {
    contentType: 'image/png',
    data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    credit: 'Demo Photographer',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Demo_portrait.png',
};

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
        const artwork = mkdtempSync(join(tmpdir(), 'discfolio-demo-page-'));
        mkdirSync(join(artwork, 'artist'));
        for (const id of demoPageArtistIds)
            writeFileSync(
                join(artwork, 'artist', `${id}.json`),
                JSON.stringify(storedImage),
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
                DISCFOLIO_DEMO_ARTWORK_DIR: artwork,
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
            await waitForServer(`${base}/demo`, child, { logs: () => logs });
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
            const cards = page.locator('[data-slot="demo-card"]');
            const hrefs = await cards
                .getByRole('link')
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
                const link = card.getByRole('link');
                const title = (await link.innerText()).trim();
                const description = card.locator(
                    '[data-slot="demo-card-description"]',
                );
                assert.equal(await description.count(), 1, title);
                assert.ok((await description.innerText()).trim().length > 10);
            }
            for (const href of hrefs) {
                const response = await page.goto(`${base}${href}`);
                assert.ok(response?.ok(), String(href));
            }
            // The Artist page's image comes from the mock services.
            const artistHref = hrefs.find((h) => h?.startsWith('/artists/'));
            await page.goto(`${base}${artistHref}`);
            const portrait = page
                .getByRole('figure')
                .filter({ hasText: storedImage.credit });
            await portrait.waitFor();
            assert.equal(
                await portrait
                    .getByRole('link', { name: 'Wikimedia Commons' })
                    .getAttribute('href'),
                storedImage.sourceUrl,
            );
        } catch (error) {
            throw new Error(`${String(error)}\n${logs}`, { cause: error });
        } finally {
            await browser?.close();
            if (child.exitCode === null && child.signalCode === null)
                child.kill('SIGTERM');
            await once(child, 'exit').catch(() => undefined);
            rmSync(artwork, { recursive: true, force: true });
        }
    },
);
