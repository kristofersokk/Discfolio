import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

test(
    'Album visits show cached and incremental Releases and allow retry without saving',
    { timeout: 120_000 },
    async () => {
        const directory = mkdtempSync(
            join(process.cwd(), '.scratch', 'discovery-browser-'),
        );
        const fontMock = join(directory, 'fonts.cjs');
        writeFileSync(
            fontMock,
            "module.exports = new Proxy({}, { get: () => \"@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); }\" });",
        );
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
        const child = spawn(
            process.execPath,
            ['scripts/browser-test-server.mjs'],
            {
                cwd: process.cwd(),
                env: {
                    ...process.env,
                    PORT: String(port),
                    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
                    NEXT_TELEMETRY_DISABLED: '1',
                },
                stdio: ['ignore', 'pipe', 'pipe'],
            },
        );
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
                if (child.exitCode !== null || Date.now() > deadline)
                    throw new Error(`Server did not start: ${logs}`);
                if (
                    await fetch(base).then(
                        () => true,
                        () => false,
                    )
                )
                    break;
                await new Promise((resolve) => setTimeout(resolve, 250));
            }
            browser = await chromium.launch();
            const page = await browser.newPage();
            const id = '00000000-0000-4000-8000-000000000001';
            const release = (number: number, title: string) => ({
                id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
                title,
                status: 'Official',
                date: null,
                country: null,
                formats: ['cd'],
                uncertain: false,
                editionId: null,
                standard: true,
            });
            let writes = 0;
            let pageAttempts = 0;
            let offline = false;
            let fresh = false;
            let discoveries = 0;
            let continuePage: (() => void) | undefined;
            await page.route('**/api/**', async (route) => {
                const request = route.request();
                const url = new URL(request.url());
                if (url.pathname.endsWith('/releases')) {
                    if (offline) {
                        if (request.method() === 'GET')
                            await route.fulfill({
                                json: {
                                    releases: [],
                                    nextOffset: null,
                                    incomplete: true,
                                },
                            });
                        else
                            await route.fulfill({
                                status: 503,
                                json: {
                                    error: 'Catalog offline. Please retry.',
                                },
                            });
                    } else if (request.method() === 'GET') {
                        await route.fulfill({
                            json: {
                                releases: [release(2, 'Cached release')],
                                nextOffset: null,
                                incomplete: !fresh,
                                fresh,
                            },
                        });
                    } else if (url.searchParams.get('offset') === '0') {
                        discoveries += 1;
                        await route.fulfill({
                            json: {
                                releases: [
                                    release(3, 'First discovered release'),
                                ],
                                nextOffset: 1,
                                incomplete: false,
                            },
                        });
                    } else {
                        pageAttempts += 1;
                        if (pageAttempts === 1) {
                            await new Promise<void>((resolve) => {
                                continuePage = resolve;
                            });
                            await route.fulfill({
                                status: 503,
                                json: {
                                    error: 'Catalog unavailable. Please retry.',
                                },
                            });
                        } else {
                            await route.fulfill({
                                json: {
                                    releases: [
                                        release(4, 'Last discovered release'),
                                        release(3, 'First discovered release'),
                                    ],
                                    nextOffset: null,
                                    incomplete: true,
                                },
                            });
                        }
                    }
                } else if (url.pathname.endsWith('/selections')) {
                    if (request.method() !== 'GET') writes += 1;
                    await route.fulfill({
                        json: {
                            editions: [],
                            hasLibrary: false,
                            hasWishlist: false,
                        },
                    });
                } else if (url.pathname.endsWith('/editions')) {
                    await route.fulfill({
                        json:
                            request.method() === 'POST'
                                ? {
                                      ...release(3, 'First discovered release'),
                                      standard: false,
                                  }
                                : { album: null, editions: [] },
                    });
                } else if (url.pathname === `/api/albums/${id}`) {
                    await route.fulfill({
                        json: {
                            id,
                            title: 'Album',
                            artist: 'Artist',
                            year: null,
                            credits: [],
                        },
                    });
                } else if (
                    url.pathname.includes('/library') ||
                    url.pathname.includes('/wishlist')
                ) {
                    if (request.method() !== 'GET') writes += 1;
                    await route.fulfill({
                        json: url.pathname.endsWith(id) ? null : [],
                    });
                } else {
                    await route.fulfill({
                        status: 404,
                        json: { error: 'Unavailable' },
                    });
                }
            });
            await page.goto(`${base}/albums/${id}`);
            const section = page.getByRole('region', {
                name: 'Catalog releases',
            });
            await section
                .getByText('Cached release', { exact: true })
                .waitFor();
            await section
                .getByText('First discovered release', { exact: true })
                .waitFor();
            await section.getByText(/Loading releases/u).waitFor();
            const discoveredEdition = section
                .locator('.edition-editor')
                .filter({ hasText: 'First discovered release' })
                .getByLabel('Edition');
            await discoveredEdition.selectOption('unclassified');
            await discoveredEdition.waitFor({ state: 'visible' });
            await page.waitForFunction(() =>
                Array.from(document.querySelectorAll('.edition-editor')).some(
                    (element) =>
                        element.textContent?.includes(
                            'First discovered release',
                        ) &&
                        element.querySelector('select')?.value ===
                            'unclassified',
                ),
            );
            assert.equal(await discoveredEdition.inputValue(), 'unclassified');
            await page.getByRole('button', { name: 'Manage Library' }).click();
            await page
                .getByRole('dialog')
                .getByLabel('New Edition name')
                .waitFor();
            await page
                .getByRole('dialog')
                .getByRole('button', { name: 'Close' })
                .click();
            assert.ok(continuePage);
            continuePage();
            await section
                .getByRole('alert')
                .getByText(/Catalog unavailable/u)
                .waitFor();
            assert.equal(
                await section.getByText('Cached release').isVisible(),
                true,
            );
            assert.equal(
                await section.getByText('First discovered release').isVisible(),
                true,
            );
            await section.getByRole('button', { name: 'Retry' }).click();
            await section.getByText('Last discovered release').waitFor();
            assert.equal(await discoveredEdition.inputValue(), 'unclassified');
            await section.getByText(/incomplete/iu).waitFor();
            assert.equal(
                await section
                    .getByRole('button', { name: 'Retry' })
                    .isVisible(),
                true,
            );
            assert.equal(writes, 0);
            fresh = true;
            const beforeReload = discoveries;
            await page.reload();
            await section.getByText('Cached release').waitFor();
            await section
                .getByRole('button', { name: 'Refresh releases' })
                .click();
            await section.getByText('First discovered release').waitFor();
            assert.equal(discoveries, beforeReload + 1);
            fresh = false;
            offline = true;
            await page.reload();
            await section
                .getByRole('alert')
                .getByText(/Catalog offline/u)
                .waitFor();
            assert.equal(
                await section
                    .getByRole('button', { name: 'Retry' })
                    .isVisible(),
                true,
            );
            await page.getByRole('button', { name: 'Manage Library' }).click();
            await page.getByRole('dialog').getByLabel('Standard').check();
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('CD', { exact: true })
                    .isEnabled(),
                true,
            );
            assert.equal(writes, 0);
        } finally {
            await browser?.close();
            if (child.exitCode === null) {
                const exited = once(child, 'exit');
                child.kill('SIGTERM');
                await exited;
            }
            rmSync(directory, { recursive: true, force: true });
        }
    },
);
