import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { chromium, type Browser } from 'playwright';

test(
    'the clicked Album artwork participates in navigation to its detail',
    { timeout: 120_000 },
    async () => {
        const listener = createServer().listen(0, '127.0.0.1');
        await once(listener, 'listening');
        const address = listener.address();
        assert.ok(address && typeof address !== 'string');
        const port = address.port;
        await new Promise<void>((done) => listener.close(() => done()));
        const base = `http://127.0.0.1:${port}`;
        const directory = await mkdtemp(
            resolve('.scratch', 'transition-browser-'),
        );
        const fontMock = resolve(directory, 'fonts.cjs');
        await writeFile(
            fontMock,
            `module.exports = new Proxy({}, { get: () => "@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); font-weight: 100 900; }" });`,
            { flag: 'wx' },
        );
        const app = spawn(
            process.execPath,
            ['scripts/browser-test-server.mjs'],
            {
                env: {
                    ...process.env,
                    PORT: String(port),
                    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
                    NEXT_TELEMETRY_DISABLED: '1',
                    DISCFOLIO_CONFIG_DIR: directory,
                    DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                    DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                    TEMP: directory,
                    TMP: directory,
                },
                stdio: 'ignore',
            },
        );
        let browser: Browser | undefined;
        try {
            browser = await chromium.launch({
                env: { ...process.env, TEMP: directory, TMP: directory },
            });
            const page = await browser.newPage();
            await page.addInitScript(() => {
                const start = document.startViewTransition.bind(document);
                document.startViewTransition = (...args) => {
                    const transition = start(...args);
                    void transition.ready
                        .then(() => {
                            document.documentElement.dataset.transitionAnimations =
                                JSON.stringify(
                                    document
                                        .getAnimations()
                                        .map((animation) =>
                                            animation.effect instanceof
                                            KeyframeEffect
                                                ? animation.effect.pseudoElement
                                                : null,
                                        ),
                                );
                            document.documentElement.dataset.transitionDurations =
                                JSON.stringify(
                                    document
                                        .getAnimations()
                                        .filter(
                                            (animation) =>
                                                animation.effect instanceof
                                                    KeyframeEffect &&
                                                animation.effect.pseudoElement?.startsWith(
                                                    '::view-transition',
                                                ),
                                        )
                                        .map(
                                            (animation) =>
                                                animation.effect?.getTiming()
                                                    .duration,
                                        ),
                                );
                        })
                        .catch(() => {});
                    return transition;
                };
            });
            const album = (n: number) => ({
                id: `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`,
                title: `Album ${n}`,
                artist: 'Artist',
                year: '2000',
                formats: ['cd'],
                credits: [{ id: null, name: 'Artist', joinPhrase: '' }],
            });
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            await page.route('**/api/**', (route) =>
                route.fulfill({ json: [] }),
            );
            await page.route(/\/api\/(library|wishlist)$/u, (route) =>
                route.fulfill({
                    json: route.request().url().endsWith('library')
                        ? [album(1), album(2)]
                        : [],
                }),
            );
            await page.route('**/api/albums/*/editions', (route) =>
                route.fulfill({ json: { album: album(2), editions: [] } }),
            );
            await page.route('**/api/albums/*/artwork?*', (route) =>
                route.fulfill({ status: 404 }),
            );
            await page.route('**/api/albums/search?*', (route) =>
                route.fulfill({
                    json: { albums: [album(1), album(2)], nextOffset: null },
                }),
            );
            const artistId = '00000000-0000-0000-0000-000000000090';
            await page.route(`**/api/artists/${artistId}`, (route) =>
                route.fulfill({
                    json: {
                        id: artistId,
                        name: 'Artist',
                        disambiguation: null,
                        type: null,
                        country: null,
                    },
                }),
            );
            await page.route(`**/api/artists/${artistId}/albums?*`, (route) =>
                route.fulfill({
                    json: {
                        albums: [album(1), album(2)],
                        ineligibleIds: [],
                        nextOffset: null,
                        total: 2,
                    },
                }),
            );
            await page.route(
                `**/api/artists/${artistId}/eligibility`,
                (route) =>
                    route.fulfill({
                        json: { ineligibleIds: [], eligibleIds: [] },
                    }),
            );
            for (let attempt = 0; ; attempt++) {
                try {
                    await page.goto(base);
                    break;
                } catch (error) {
                    if (attempt === 100) throw error;
                    await new Promise((done) => setTimeout(done, 250));
                }
            }
            await page.getByRole('link', { name: /Album 2 Artist/u }).click();
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            await page.waitForFunction(
                () =>
                    document.documentElement.dataset.transitionAnimations !==
                    undefined,
            );
            const animations = await page
                .locator('html')
                .getAttribute('data-transition-animations');
            assert.match(
                animations ?? '',
                /view-transition-group\(album-00000000-0000-0000-0000-000000000002\)/u,
            );
            assert.match(
                animations ?? '',
                /view-transition-old\(album-00000000-0000-0000-0000-000000000002\)/u,
            );
            assert.match(
                animations ?? '',
                /view-transition-new\(album-00000000-0000-0000-0000-000000000002\)/u,
            );
            assert.doesNotMatch(
                animations ?? '',
                /view-transition-group\(album-00000000-0000-0000-0000-000000000001\)/u,
            );
            assert.match(
                animations ?? '',
                /view-transition-group\(page-content\)/u,
            );
            await page.goto(`${base}/artists/${artistId}`);
            await page
                .getByRole('link', { name: 'Album 2', exact: true })
                .click();
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            await page.evaluate(
                () =>
                    delete document.documentElement.dataset
                        .transitionAnimations,
            );
            await page.getByRole('link', { name: 'Back to artist' }).click();
            await page
                .getByRole('link', { name: 'Album 2', exact: true })
                .waitFor();
            await page.waitForFunction(
                () =>
                    document.documentElement.dataset.transitionAnimations !==
                    undefined,
            );
            const backAnimations = await page
                .locator('html')
                .getAttribute('data-transition-animations');
            assert.match(
                backAnimations ?? '',
                /view-transition-old\(album-00000000-0000-0000-0000-000000000002\)/u,
            );
            assert.match(
                backAnimations ?? '',
                /view-transition-new\(album-00000000-0000-0000-0000-000000000002\)/u,
            );
            await page.goto(`${base}/search`);
            await page.getByLabel('Artist or album').fill('Album');
            await page.getByRole('link', { name: /Album 2 Artist/u }).waitFor();
            await page
                .locator('.album-card')
                .filter({ hasText: 'Album 2' })
                .locator('.album-art')
                .click();
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            await page.waitForFunction(
                () =>
                    document.documentElement.dataset.transitionAnimations !==
                    undefined,
            );
            const searchAnimations = await page
                .locator('html')
                .getAttribute('data-transition-animations');
            assert.match(
                searchAnimations ?? '',
                /view-transition-old\(album-00000000-0000-0000-0000-000000000002\)/u,
            );
            assert.match(
                searchAnimations ?? '',
                /view-transition-new\(album-00000000-0000-0000-0000-000000000002\)/u,
            );
            await page.evaluate(
                () =>
                    delete document.documentElement.dataset
                        .transitionAnimations,
            );
            await page.getByRole('link', { name: 'Back to search' }).click();
            await page
                .getByRole('heading', { name: 'Search albums' })
                .waitFor();
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.goto(base);
            await page.getByRole('link', { name: /Album 2 Artist/u }).focus();
            await page.keyboard.press('Enter');
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            await page.waitForFunction(
                () =>
                    document.documentElement.dataset.transitionDurations !==
                    undefined,
            );
            const durations: unknown = JSON.parse(
                (await page
                    .locator('html')
                    .getAttribute('data-transition-durations')) ?? 'null',
            );
            assert.ok(
                Array.isArray(durations) &&
                    durations.every((duration: unknown) => duration === 0),
            );
            await page.goto(base);
            await page.evaluate(() => {
                Object.defineProperty(document, 'startViewTransition', {
                    value: undefined,
                    configurable: true,
                });
            });
            await page.getByRole('link', { name: /Album 2 Artist/u }).click();
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            await page.getByRole('link', { name: 'Back to search' }).click();
            await page
                .getByRole('heading', { name: 'Search albums' })
                .waitFor();
        } finally {
            await browser?.close();
            if (app.exitCode === null && app.signalCode === null) {
                const exited = once(app, 'exit');
                app.kill();
                await exited;
            }
            await rm(directory, { recursive: true, force: true });
        }
    },
);
