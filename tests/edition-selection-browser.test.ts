import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { chromium, type Page } from 'playwright';
import { createDatabaseConfig } from '../src/db/config.ts';

async function holdGetRequest(page: Page, url: string) {
    let releaseRequest: (() => void) | undefined;
    let resolveStarted: (() => void) | undefined;
    let resolveContinued: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
        resolveStarted = resolve;
    });
    const continued = new Promise<void>((resolve) => {
        resolveContinued = resolve;
    });
    await page.route(url, async (route) => {
        if (route.request().method() !== 'GET') {
            await route.continue();
            return;
        }
        resolveStarted?.();
        await new Promise<void>((resolve) => {
            releaseRequest = resolve;
        });
        await route.continue();
        resolveContinued?.();
    });
    return {
        started,
        async release() {
            const intercepted = releaseRequest !== undefined;
            releaseRequest?.();
            if (intercepted) await continued;
            await page.unroute(url);
        },
    };
}

async function openAlbumMenuItem(page: Page, name: string) {
    await page.waitForFunction(() => {
        const trigger = document.querySelector<HTMLButtonElement>(
            '[aria-label="Album actions"]',
        );
        return trigger !== null && !trigger.disabled;
    });
    await page.getByLabel('Album actions').click();
    const item = page.getByRole('menuitem', { name });
    await item.waitFor({ state: 'visible' });
    await item.click();
}

test(
    'Edition selections keep sidebar counts distinct and stable across navigation',
    { timeout: 120_000 },
    async () => {
        const directory = mkdtempSync(
            join(process.cwd(), '.scratch', 'edition-browser-'),
        );
        const previousTemp = process.env.TEMP;
        const previousTmp = process.env.TMP;
        process.env.TEMP = directory;
        process.env.TMP = directory;
        const id = '00000000-0000-4000-8000-000000000001';
        const config = createDatabaseConfig(directory);
        const orm = await MikroORM.init({
            ...config,
            migrations: { ...config.migrations, snapshot: false },
        });
        await orm.migrator.up();
        await orm.em
            .getConnection()
            .execute(
                'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                [id, 'Example Album', 'Artist', '[]'],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into cached_artwork (source, content_type, data) values (?, ?, ?)',
                [
                    `group:${id}`,
                    'image/png',
                    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
                ],
            );
        await orm.close();
        const portServer = createServer();
        portServer.listen(0, '127.0.0.1');
        await once(portServer, 'listening');
        const address = portServer.address();
        assert.ok(address && typeof address !== 'string');
        const port = address.port;
        await new Promise<void>((resolve, reject) =>
            portServer.close((error) => (error ? reject(error) : resolve())),
        );
        const fontMock = join(directory, 'font.cjs');
        writeFileSync(
            fontMock,
            `module.exports = new Proxy({}, { get: () => "@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); }" });`,
        );
        const child = spawn(
            process.execPath,
            [join(process.cwd(), 'scripts', 'browser-test-server.mjs')],
            {
                cwd: process.cwd(),
                env: {
                    ...process.env,
                    PORT: String(port),
                    DISCFOLIO_CONFIG_DIR: directory,
                    DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                    DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
                    NEXT_TELEMETRY_DISABLED: '1',
                    TEMP: directory,
                    TMP: directory,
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
            const base = `http://127.0.0.1:${port}`;
            const deadline = Date.now() + 60_000;
            while (true) {
                if (child.exitCode !== null) throw new Error(logs);
                try {
                    if ((await fetch(base)).ok) break;
                } catch {}
                if (Date.now() > deadline)
                    throw new Error(`Server did not start: ${logs}`);
                await new Promise((resolve) => setTimeout(resolve, 250));
            }
            browser = await chromium.launch({
                env: { ...process.env, TEMP: directory, TMP: directory },
            });
            const cachePage = await browser.newPage();
            const cdp = await cachePage.context().newCDPSession(cachePage);
            await cdp.send('Network.enable');
            const cacheHits: boolean[] = [];
            cdp.on('Network.responseReceived', ({ response }) => {
                if (
                    response.url.includes('/artwork?') &&
                    response.url.includes('v=')
                )
                    cacheHits.push(Boolean(response.fromDiskCache));
            });
            await cachePage.goto(`${base}/albums/${id}`);
            await cachePage.locator('.album-hero .album-art img').waitFor();
            cacheHits.length = 0;
            await cachePage.reload();
            await cachePage.locator('.album-hero .album-art img').waitFor();
            assert.ok(
                cacheHits.length > 0 && cacheHits.every(Boolean),
                'versioned artwork should be served from browser cache on reload',
            );
            await cachePage.close();
            const page = await browser.newPage({
                viewport: { width: 390, height: 844 },
            });
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            const releasesRoute = `**/api/albums/${id}/releases?*`;
            await page.route(releasesRoute, (route) =>
                route.fulfill({
                    json: {
                        releases: [],
                        nextOffset: null,
                        incomplete: true,
                        fresh: false,
                    },
                }),
            );
            await page.goto(`${base}/albums/${id}`);
            const albumHero = page.locator('.album-hero');
            await albumHero.waitFor();
            await page
                .getByRole('status')
                .filter({ hasText: 'Catalog results may be incomplete.' })
                .waitFor();
            await page
                .getByRole('status')
                .filter({
                    hasText:
                        'No Releases loaded yet; catalog discovery may be incomplete.',
                })
                .waitFor();
            const back = page.getByRole('link', { name: 'Back' });
            const releaseTabList = page.locator(
                '.release-tabs .segmented-tabs-list',
            );
            await releaseTabList.waitFor();
            assert.deepEqual(
                await releaseTabList.evaluate((element) => {
                    const style = getComputedStyle(element);
                    return [style.scrollbarWidth, style.overflowX];
                }),
                ['thin', 'auto'],
            );
            assert.equal(
                new URL((await back.getAttribute('href')) ?? '', base).pathname,
                '/search',
            );
            const heroActions: [string, string][] = [
                ['Add Album to Library', 'false'],
                ['Add Album to Wishlist', 'false'],
            ];
            for (const [name, pressed] of heroActions) {
                const action = albumHero.getByRole('button', { name });
                assert.equal(
                    await action.getAttribute('aria-pressed'),
                    pressed,
                );
            }
            const libraryAction = albumHero.getByRole('button', {
                name: 'Add Album to Library',
            });
            await page.waitForFunction(() => {
                const button = document.querySelector<HTMLButtonElement>(
                    '.hero-collection-action',
                );
                return button !== null && !button.disabled;
            });
            await libraryAction.focus();
            await libraryAction.locator('.collection-action-tooltip').waitFor();
            const albumActions = page.getByRole('button', {
                name: 'Album actions',
            });
            await albumActions.click();
            const albumMenu = page.getByRole('menu');
            await albumMenu.waitFor();
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Escape');
            await albumMenu.waitFor({ state: 'hidden' });
            assert.equal(
                await albumActions.evaluate(
                    (element) => element === document.activeElement,
                ),
                true,
            );
            const editionActions = page.getByRole('button', {
                name: 'Standard Edition actions',
            });
            await editionActions.focus();
            await page.keyboard.press('Enter');
            await page.getByRole('menu').waitFor();
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Escape');
            await page.getByRole('menu').waitFor({ state: 'hidden' });
            assert.equal(
                await editionActions.evaluate(
                    (element) => element === document.activeElement,
                ),
                true,
            );
            for (const width of [320, 768, 1280]) {
                await page.setViewportSize({ width, height: 844 });
                assert.equal(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <=
                            window.innerWidth,
                    ),
                    true,
                );
                assert.equal(
                    await albumHero.evaluate(
                        (element) =>
                            getComputedStyle(element).gridTemplateColumns.split(
                                ' ',
                            ).length,
                    ),
                    width <= 672 ? 1 : 2,
                );
            }
            await page.setViewportSize({ width: 390, height: 844 });
            await page
                .getByRole('button', { name: 'Add Album to Library' })
                .click();
            const dialog = page.getByRole('dialog');
            const newEditionName = dialog.getByLabel('New Edition name');
            assert.equal(
                await dialog
                    .getByLabel('Standard')
                    .evaluate((input) => input === document.activeElement),
                true,
            );
            assert.equal(
                await newEditionName.getAttribute('placeholder'),
                null,
            );
            await newEditionName.evaluate((input) => input.blur());
            for (const width of [390, 1280]) {
                await page.setViewportSize({ width, height: 844 });
                const inputStyle = await newEditionName.evaluate((input) => {
                    const style = getComputedStyle(input);
                    return {
                        border: style.borderTopStyle,
                        borderColor: style.borderTopColor,
                        background: style.backgroundColor,
                    };
                });
                assert.notEqual(inputStyle.border, 'none');
                assert.notEqual(inputStyle.borderColor, inputStyle.background);
            }
            await page.setViewportSize({ width: 390, height: 844 });
            await dialog
                .getByRole('button', { name: 'Add named Edition' })
                .click();
            assert.equal(
                await newEditionName.getAttribute('aria-invalid'),
                'true',
            );
            assert.ok(
                (
                    await newEditionName.getAttribute('aria-describedby')
                )?.includes('edition-selection-error'),
            );
            assert.equal(
                await newEditionName.evaluate(
                    (input) => input === document.activeElement,
                ),
                true,
            );
            await dialog.getByLabel('Standard').check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog
                .getByRole('alert')
                .getByText(/at least one owned format/i)
                .waitFor();
            assert.deepEqual(
                await (await page.request.get(`${base}/api/library`)).json(),
                [],
            );
            await dialog.getByLabel('CD', { exact: true }).check();
            await dialog.getByLabel('Vinyl/LP', { exact: true }).check();
            await newEditionName.fill('Deluxe');
            await dialog
                .getByRole('button', { name: 'Add named Edition' })
                .click();
            await dialog
                .getByRole('group', { name: 'Deluxe' })
                .getByLabel('Digital')
                .check();
            assert.deepEqual(
                await (await page.request.get(`${base}/api/library`)).json(),
                [],
            );
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            const savedToast = page
                .locator('[data-toast-kind="success"]')
                .filter({ hasText: 'Library selections saved.' });
            await savedToast.waitFor();
            assert.equal(await savedToast.count(), 1);
            assert.equal(
                await albumHero
                    .getByRole('button', {
                        name: 'Remove Album from Library',
                    })
                    .evaluate((element) => element === document.activeElement),
                true,
            );
            await openAlbumMenuItem(page, 'Manage Wishlist');
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            assert.equal(
                await albumActions.evaluate(
                    (element) => element === document.activeElement,
                ),
                true,
            );
            assert.equal(
                (await (await page.request.get(`${base}/api/library`)).json())
                    .length,
                2,
            );
            assert.equal(
                await albumHero
                    .getByRole('button', {
                        name: 'Remove Album from Library',
                    })
                    .getAttribute('aria-pressed'),
                'true',
            );
            assert.equal(
                await albumHero
                    .getByRole('button', { name: 'Add Album to Wishlist' })
                    .getAttribute('aria-pressed'),
                'false',
            );
            assert.equal(
                await page
                    .getByRole('button', {
                        name: 'Remove Standard Edition from Library',
                    })
                    .getAttribute('aria-pressed'),
                'true',
            );
            await page
                .getByRole('link', { name: 'Library', description: '1 album' })
                .waitFor();
            await page
                .getByRole('link', {
                    name: 'Wishlist',
                    description: '0 albums',
                })
                .waitFor();
            const artworkRoute = '**/api/albums/*/artwork**';
            await page.route(artworkRoute, (route) => {
                return route.fulfill({
                    contentType: 'image/svg+xml',
                    body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="red"/></svg>',
                });
            });
            await page.route('**/api/albums/*/refresh', (route) =>
                route.fulfill({ json: { incomplete: false, next: null } }),
            );
            await page.reload();
            const editionArtwork = page
                .locator('.edition-cards .album-art img')
                .first();
            await editionArtwork.waitFor();
            await page
                .locator('.edition-cards .album-art img')
                .last()
                .waitFor();
            assert.equal(
                await editionArtwork.evaluate(
                    (image) => getComputedStyle(image).objectFit,
                ),
                'contain',
            );
            const frame = await editionArtwork.locator('..').boundingBox();
            assert.ok(frame && Math.abs(frame.width - frame.height) < 1);
            let responses = 0;
            const refreshedArtwork = page.waitForResponse(
                (response) =>
                    response.url().includes('/artwork') &&
                    response.request().resourceType() === 'fetch' &&
                    ++responses === 3,
                { timeout: 10_000 },
            );
            await openAlbumMenuItem(page, 'Refresh album metadata');
            const refreshToast = page
                .locator('[data-toast-kind="success"]')
                .filter({ hasText: 'Catalog metadata refreshed.' });
            await refreshToast.waitFor();
            const previouslyFocused = await page.evaluateHandle(
                () => document.activeElement,
            );
            const dismissToast = refreshToast.getByRole('button', {
                name: 'Dismiss notification',
            });
            await dismissToast.focus();
            await dismissToast.click();
            await page.waitForFunction(
                (element) => document.activeElement === element,
                previouslyFocused,
            );
            assert.equal(
                await previouslyFocused.evaluate(
                    (element) => element === document.activeElement,
                ),
                true,
            );
            await previouslyFocused.dispose();
            await refreshedArtwork;
            await page.unroute(artworkRoute);
            await page.unroute('**/api/albums/*/refresh');
            const delayedNavigationCount = await holdGetRequest(
                page,
                '**/api/library',
            );
            try {
                await page
                    .getByRole('navigation', { name: 'Main navigation' })
                    .getByRole('link', { name: 'Wishlist' })
                    .click();
                await page.waitForURL('**/wishlist');
                await page
                    .getByRole('heading', { name: 'Your wishlist is empty' })
                    .waitFor();
                const libraryLink = page.getByRole('link', {
                    name: 'Library',
                    description: '1 album',
                });
                assert.equal(await libraryLink.count(), 1);
                assert.equal(
                    await libraryLink.getByText('1', { exact: true }).count(),
                    1,
                );
            } finally {
                await delayedNavigationCount.release();
            }
            await page.goto(`${base}/albums/${id}`);
            await page
                .getByRole('link', { name: 'Library', description: '1 album' })
                .waitFor();
            await page
                .getByRole('link', {
                    name: 'Wishlist',
                    description: '0 albums',
                })
                .waitFor();
            const delayedMembershipRefresh = await holdGetRequest(
                page,
                '**/api/library',
            );
            try {
                const albumActions = page.getByLabel('Album actions');
                await page.waitForFunction(() => {
                    const trigger = document.querySelector<HTMLButtonElement>(
                        '[aria-label="Album actions"]',
                    );
                    return trigger !== null && !trigger.disabled;
                });
                await albumActions.click();
                const manageWishlist = page.getByRole('menuitem', {
                    name: 'Manage Wishlist',
                });
                await manageWishlist.waitFor({ state: 'visible' });
                await manageWishlist.focus();
                await page.keyboard.press('Escape');
                await manageWishlist.waitFor({
                    state: 'hidden',
                    timeout: 2_000,
                });
                assert.equal(
                    await albumActions.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                await albumActions.click();
                await manageWishlist.click();
                await dialog.getByLabel('Deluxe').check();
                await dialog
                    .getByRole('button', { name: 'Save selections' })
                    .click();
                await dialog.waitFor({ state: 'hidden' });
                await delayedMembershipRefresh.started;
                assert.equal(
                    await page
                        .getByRole('link', {
                            name: 'Library',
                            description: '1 album',
                        })
                        .count(),
                    1,
                );
            } finally {
                await delayedMembershipRefresh.release();
            }
            await page
                .getByRole('link', { name: 'Wishlist', description: '1 album' })
                .waitFor();
            const wished = await (
                await page.request.get(`${base}/api/wishlist`)
            ).json();
            assert.equal(wished[0].editionName, 'Deluxe');
            assert.deepEqual(wished[0].formats, []);
            await page.reload();
            await openAlbumMenuItem(page, 'Manage Wishlist');
            assert.deepEqual(
                (await dialog.locator('legend').allTextContents()).map((item) =>
                    item.trim(),
                ),
                ['Standard', 'Deluxe'],
            );
            await dialog.getByLabel('Standard').check();
            await dialog
                .getByRole('group', { name: 'Standard' })
                .getByLabel('CD', { exact: true })
                .check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            const updated = await (
                await page.request.get(`${base}/api/wishlist`)
            ).json();
            assert.deepEqual(
                updated.find(
                    (item: { editionName?: string }) => !item.editionName,
                ).formats,
                ['cd'],
            );
            assert.deepEqual(
                updated.find(
                    (item: { editionName?: string }) =>
                        item.editionName === 'Deluxe',
                ).formats,
                [],
            );
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog
                .getByLabel('Remove Deluxe from Wishlist')
                .waitFor({ timeout: 2_000 });
            await dialog.getByLabel('Remove Deluxe from Wishlist').check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            const remainingWishes = await (
                await page.request.get(`${base}/api/wishlist`)
            ).json();
            assert.equal(remainingWishes.length, 1);
            assert.deepEqual(remainingWishes[0].formats, ['cd']);
            await openAlbumMenuItem(page, 'Manage Wishlist');
            await dialog.getByLabel('Deluxe', { exact: true }).check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog.getByLabel('Remove Deluxe from Wishlist').check();
            const selectionsRoute = `**/api/albums/${id}/selections`;
            await page.route(selectionsRoute, async (route) => {
                if (route.request().method() === 'PUT')
                    await route.fulfill({
                        status: 503,
                        json: { error: 'Storage unavailable.' },
                    });
                else await route.continue();
            });
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog
                .getByRole('alert')
                .filter({ hasText: 'Storage unavailable.' })
                .waitFor();
            await page
                .locator('[data-toast-kind="error"]')
                .filter({ hasText: 'Selections could not be saved.' })
                .waitFor();
            assert.equal(
                await dialog
                    .getByRole('button', { name: 'Save selections' })
                    .isEnabled(),
                true,
            );
            assert.equal(
                (await (await page.request.get(`${base}/api/wishlist`)).json())
                    .length,
                2,
            );
            await page.unroute(selectionsRoute);
            await page.route(selectionsRoute, async (route) => {
                if (route.request().method() === 'PUT') {
                    await route.fetch();
                    await route.abort();
                } else await route.continue();
            });
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden', timeout: 5_000 });
            await page
                .locator('[data-toast-kind="success"]')
                .filter({ hasText: 'Library selections saved.' })
                .waitFor();
            const confirmedWishes = await (
                await page.request.get(`${base}/api/wishlist`)
            ).json();
            assert.equal(confirmedWishes.length, 1);
            await page.unroute(selectionsRoute);

            await openAlbumMenuItem(page, 'Manage Wishlist');
            await dialog.getByLabel('Deluxe', { exact: true }).check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog.getByLabel('Remove Deluxe from Wishlist').check();
            await page.route(`**/api/albums/${id}/selections`, (route) =>
                route.fulfill({
                    status: 503,
                    json: { error: 'Storage unavailable.' },
                }),
            );
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog
                .getByRole('alert')
                .filter({ hasText: /could not be confirmed.*reload/i })
                .waitFor({ timeout: 2_000 });
            assert.equal(
                await dialog
                    .getByRole('button', { name: 'Save selections' })
                    .isDisabled(),
                true,
            );
            await page.unroute(selectionsRoute);
            await page.reload();
            let removalWarning = '';
            page.once('dialog', (confirmation) => {
                removalWarning = confirmation.message();
                return confirmation.accept();
            });
            await page
                .getByRole('button', {
                    name: 'Remove Standard Edition from Library',
                })
                .click();
            await page
                .locator('[data-toast-kind="success"]')
                .filter({ hasText: 'Standard Edition removed from Library.' })
                .waitFor();
            assert.match(removalWarning, /cached artwork (?:will )?remain/i);
            assert.match(removalWarning, /collection metadata/i);
            const libraryAfterEdition = await (
                await page.request.get(`${base}/api/library`)
            ).json();
            assert.deepEqual(
                libraryAfterEdition.map(
                    (item: { editionName?: string }) => item.editionName,
                ),
                ['Deluxe'],
            );
            assert.equal(
                (await (await page.request.get(`${base}/api/wishlist`)).json())
                    .length,
                2,
            );
            await page
                .getByRole('link', { name: 'Library', description: '1 album' })
                .waitFor();
            await page
                .getByRole('link', { name: 'Wishlist', description: '1 album' })
                .waitFor();
            await page.getByLabel('Deluxe Edition actions').click();
            await page
                .getByRole('menuitem', {
                    name: 'Edit Deluxe Library selections and exact Releases',
                })
                .click();
            assert.equal(
                await dialog.getByRole('group', { name: 'Deluxe' }).count(),
                1,
            );
            assert.equal(
                await dialog.getByRole('group', { name: 'Standard' }).count(),
                0,
            );
            await dialog.getByRole('button', { name: 'Close' }).click();
            assert.equal(
                await page
                    .getByRole('button', {
                        name: 'Deluxe Edition actions',
                    })
                    .evaluate((element) => document.activeElement === element),
                true,
            );
            page.once('dialog', (confirmation) => {
                assert.match(
                    confirmation.message(),
                    /Cached artwork will remain/i,
                );
                assert.doesNotMatch(
                    confirmation.message(),
                    /may delete local collection metadata and artwork/i,
                );
                confirmation.accept();
            });
            await page
                .getByRole('button', { name: 'Remove Album from Library' })
                .click();
            await page
                .locator('[data-toast-kind="success"]')
                .filter({ hasText: 'this Album removed from Library.' })
                .waitFor();
            assert.deepEqual(
                await (await page.request.get(`${base}/api/library`)).json(),
                [],
            );
            await page
                .getByRole('link', { name: 'Library', description: '0 albums' })
                .waitFor();
            assert.equal(
                (await (await page.request.get(`${base}/api/wishlist`)).json())
                    .length,
                2,
            );
            await page
                .getByRole('link', { name: 'Wishlist', description: '1 album' })
                .waitFor();

            await page.unroute(releasesRoute);
            let assigned = false;
            const releaseId = '00000000-0000-4000-8000-000000000022';
            await page.route(releasesRoute, (route) =>
                route.fulfill({
                    json: {
                        releases: [
                            {
                                id: releaseId,
                                title: 'Retryable release',
                                status: 'Official',
                                date: '2000-10-02',
                                country: 'GB',
                                formats: ['cd'],
                                uncertain: false,
                                editionId: null,
                                standard: assigned,
                            },
                        ],
                        nextOffset: null,
                        incomplete: false,
                        fresh: true,
                    },
                }),
            );
            await page.reload();
            const releases = page.getByRole('region', { name: 'Releases' });
            const release = releases
                .locator('.edition-editor')
                .filter({ hasText: 'Retryable release' });
            const editionSelect = release.getByLabel('Edition');
            await editionSelect.waitFor();
            let assignmentAttempts = 0;
            const editionsRoute = `**/api/albums/${id}/editions`;
            await page.route(editionsRoute, async (route) => {
                if (route.request().method() !== 'POST') {
                    await route.continue();
                    return;
                }
                assignmentAttempts += 1;
                if (assignmentAttempts === 1) {
                    await route.fulfill({
                        status: 503,
                        json: { error: 'Storage unavailable.' },
                    });
                    return;
                }
                assigned = true;
                await route.fulfill({
                    json: {
                        id: releaseId,
                        title: 'Retryable release',
                        status: 'Official',
                        date: '2000-10-02',
                        country: 'GB',
                        formats: ['cd'],
                        uncertain: false,
                        editionId: null,
                        standard: true,
                    },
                });
            });
            await editionSelect.selectOption('standard');
            await releases
                .getByRole('alert')
                .filter({ hasText: 'Storage unavailable.' })
                .waitFor();
            await releases
                .getByRole('button', { name: 'Retry assignment' })
                .click();
            await page
                .locator('[data-toast-kind="success"]')
                .filter({ hasText: 'Release assignment updated.' })
                .waitFor();
            assert.equal(assignmentAttempts, 2);
            assert.equal(await editionSelect.inputValue(), 'standard');
            await page.unroute(editionsRoute);
        } finally {
            await browser?.close();
            if (child.exitCode === null) {
                const exited = once(child, 'exit');
                child.kill();
                await exited;
            }
            if (previousTemp === undefined) delete process.env.TEMP;
            else process.env.TEMP = previousTemp;
            if (previousTmp === undefined) delete process.env.TMP;
            else process.env.TMP = previousTmp;
            rmSync(directory, { recursive: true, force: true });
        }
    },
);
