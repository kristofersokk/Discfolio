import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { chromium, type Page } from 'playwright';
import { createDatabaseConfig } from '@/db/config';
import { fitsWindow } from './support/fits-window.ts';
import { readUntil } from './support/read-until.ts';
import { waitForServer } from './support/wait-for-server.ts';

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
        // Derived Editions with a Release each, as Release discovery would
        // have stored them.
        const standardId = '00000000-0000-4000-8000-0000000000e1';
        await orm.em
            .getConnection()
            .execute(
                "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition'), ('00000000-0000-4000-8000-0000000000e2', ?, 'unknown', 'Unknown edition')",
                [standardId, id, id],
            );
        await orm.em
            .getConnection()
            .execute(
                "insert into catalog_releases (id, album_id, edition_id, title, formats) values ('00000000-0000-4000-8000-0000000000a1', ?, ?, 'Standard Release', '[]'), ('00000000-0000-4000-8000-0000000000a2', ?, '00000000-0000-4000-8000-0000000000e2', 'Unknown Release', '[]')",
                [id, standardId, id],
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
        const child = spawn(
            process.execPath,
            [join(process.cwd(), 'scripts', 'browser-test-server.mjs')],
            {
                windowsHide: true,
                cwd: process.cwd(),
                env: {
                    ...process.env,
                    PORT: String(port),
                    DISCFOLIO_CONFIG_DIR: directory,
                    DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                    DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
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
            await waitForServer(base, child, { logs: () => logs });
            browser = await chromium.launch({
                env: { ...process.env, TEMP: directory, TMP: directory },
            });
            const cachePage = await browser.newPage();
            const cdp = await cachePage.context().newCDPSession(cachePage);
            await cdp.send('Network.enable');
            const cacheHits: boolean[] = [];
            // Only the Album artwork: the Edition cards' artwork can load for
            // the first time after the reload, so it cannot be cached yet.
            cdp.on('Network.responseReceived', ({ response }) => {
                if (response.url.includes(`/api/albums/${id}/artwork?v=`))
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
                .filter({ hasText: 'Catalog results may be incomplete;' })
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
            // The track shows a fade instead of a scrollbar.
            assert.deepEqual(
                await releaseTabList.evaluate((element) => {
                    const style = getComputedStyle(element);
                    return [style.scrollbarWidth, style.overflowX];
                }),
                ['none', 'auto'],
            );
            assert.equal(
                new URL((await back.getAttribute('href')) ?? '', base).pathname,
                '/',
            );
            // The names say the action, so no collection action is a toggle.
            for (const name of [
                'Add Album to Library',
                'Add Album to Wishlist',
            ]) {
                const action = albumHero.getByRole('button', { name });
                assert.equal(await action.getAttribute('aria-pressed'), null);
            }
            const libraryAction = albumHero.getByRole('button', {
                name: 'Add Album to Library',
            });
            await page.waitForFunction(() => {
                const button = document.querySelector<HTMLButtonElement>(
                    '.album-hero-actions button',
                );
                return button !== null && !button.disabled;
            });
            await libraryAction.focus();
            // The hero actions are labelled, not icon-only.
            assert.equal(await libraryAction.innerText(), 'Library');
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
                name: 'Standard edition actions',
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
                assert.equal(await fitsWindow(page), true);
                assert.equal(
                    await albumHero.evaluate(
                        (element) =>
                            getComputedStyle(element).gridTemplateColumns.split(
                                ' ',
                            ).length,
                    ),
                    // At 768 the sidebar leaves the panel too little room.
                    width <= 768 ? 1 : 2,
                );
            }
            await page.setViewportSize({ width: 390, height: 844 });
            await page
                .getByRole('button', { name: 'Add Album to Library' })
                .click();
            const dialog = page.getByRole('dialog');
            // The dialog moves the focus a frame after it opens.
            assert.equal(
                await readUntil(
                    () =>
                        dialog
                            .getByLabel('Standard edition')
                            .evaluate(
                                (input) => input === document.activeElement,
                            ),
                    Boolean,
                ),
                true,
            );
            assert.equal(
                await dialog.getByLabel('New Edition name').count(),
                0,
            );
            await dialog.getByLabel('Standard edition').check();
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
            // An owned format checkbox is drawn in the owned (secondary) green.
            assert.equal(
                await dialog
                    .getByLabel('CD', { exact: true })
                    .evaluate((box) => getComputedStyle(box).backgroundColor),
                'rgb(47, 184, 106)',
            );
            await dialog.getByLabel('Vinyl/LP', { exact: true }).check();
            await dialog.getByLabel('Unknown edition').check();
            await dialog
                .getByRole('group', { name: 'Unknown edition' })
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
                        name: 'In Library: remove Album',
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
            // The on hero action's name starts with its visible label.
            const inLibrary = albumHero.getByRole('button', {
                name: 'In Library: remove Album',
                exact: true,
            });
            assert.equal(await inLibrary.textContent(), 'In Library');
            assert.equal(await inLibrary.getAttribute('aria-pressed'), null);
            assert.equal(
                await albumHero
                    .getByRole('button', { name: 'Add Album to Wishlist' })
                    .getAttribute('aria-pressed'),
                null,
            );
            assert.equal(
                await page
                    .getByRole('button', {
                        name: 'Remove Standard edition from Library',
                    })
                    .getAttribute('aria-pressed'),
                null,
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
                route.fulfill({
                    json: { incomplete: false, retryable: false, next: null },
                }),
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
            // Release discovery derives the Editions again and reloads their artwork.
            await page.waitForFunction(
                () =>
                    document.querySelectorAll(
                        '.album-detail .edition-cards .album-art img',
                    ).length === 2,
            );
            await page.waitForLoadState('networkidle');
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
                });
                assert.equal(
                    await albumActions.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                await albumActions.click();
                await manageWishlist.click();
                await dialog.getByLabel('Unknown edition').check();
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
            assert.equal(wished[0].editionName, 'Unknown edition');
            assert.deepEqual(wished[0].formats, []);
            await page.reload();
            await openAlbumMenuItem(page, 'Manage Wishlist');
            assert.deepEqual(
                (await dialog.locator('legend').allTextContents()).map((item) =>
                    item.trim(),
                ),
                ['Standard edition', 'Unknown edition'],
            );
            await dialog.getByLabel('Standard edition').check();
            await dialog
                .getByRole('group', { name: 'Standard edition' })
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
                        item.editionName === 'Unknown edition',
                ).formats,
                [],
            );
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog
                .getByLabel('Remove Unknown edition from Wishlist')
                .waitFor();
            await dialog
                .getByLabel('Remove Unknown edition from Wishlist')
                .check();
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
            await dialog.getByLabel('Unknown edition', { exact: true }).check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog
                .getByLabel('Remove Unknown edition from Wishlist')
                .check();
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
            // An error toast carries the "!" mark, not only a coloured stripe.
            assert.equal(
                await page
                    .locator(
                        '[data-toast-kind="error"] [data-slot="error-mark"]',
                    )
                    .count(),
                1,
            );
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
            await dialog.getByLabel('Unknown edition', { exact: true }).check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog
                .getByLabel('Remove Unknown edition from Wishlist')
                .check();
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
                .waitFor();
            assert.equal(
                await dialog
                    .getByRole('button', { name: 'Save selections' })
                    .isDisabled(),
                true,
            );
            // It stays unavailable until a reload, but keeps the focus.
            assert.equal(
                await dialog
                    .getByRole('button', { name: 'Save selections' })
                    .evaluate((element) => element === document.activeElement),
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
                    name: 'Remove Standard edition from Library',
                })
                .click();
            await page
                .locator('[data-toast-kind="success"]')
                .filter({ hasText: 'Standard edition removed from Library.' })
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
                ['Unknown edition'],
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
            await page.getByLabel('Unknown edition actions').click();
            await page
                .getByRole('menuitem', {
                    name: 'Edit Unknown edition Library selections and exact Releases',
                })
                .click();
            assert.equal(
                await dialog
                    .getByRole('group', { name: 'Unknown edition' })
                    .count(),
                1,
            );
            assert.equal(
                await dialog
                    .getByRole('group', { name: 'Standard edition' })
                    .count(),
                0,
            );
            await dialog.getByRole('button', { name: 'Close' }).click();
            assert.equal(
                await page
                    .getByRole('button', {
                        name: 'Unknown edition actions',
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
            const removalRoute = '**/api/albums/*/selections';
            let releaseRemoval: () => void = () => {};
            const removalHeld = new Promise<void>((resolve) => {
                releaseRemoval = resolve;
            });
            await page.route(removalRoute, async (route) => {
                if (route.request().method() !== 'DELETE')
                    return route.fallback();
                await removalHeld;
                return route.continue();
            });
            const heroRemove = page.getByRole('button', {
                name: 'In Library: remove Album',
            });
            await heroRemove.click();
            // While the removal runs, the owned action shows the pending
            // state (a Spinner, still solid) and the others only fade.
            await heroRemove.locator('[data-slot="spinner"]').waitFor();
            assert.equal(await heroRemove.isDisabled(), true);
            assert.equal(await heroRemove.getAttribute('data-pending'), '');
            const heroWishlist = page
                .locator('.album-hero-actions')
                .getByRole('button', { name: /Wishlist/u });
            assert.equal(await heroWishlist.isDisabled(), true);
            assert.equal(await heroWishlist.getAttribute('data-pending'), null);
            releaseRemoval();
            await page.unroute(removalRoute);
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
            const releaseId = '00000000-0000-4000-8000-000000000022';
            await page.route(releasesRoute, (route) =>
                route.fulfill({
                    json: {
                        releases: [
                            {
                                id: releaseId,
                                title: 'Derived release',
                                status: 'Official',
                                date: '2000-10-02',
                                country: 'GB',
                                formats: ['cd'],
                                uncertain: false,
                                editionId: standardId,
                            },
                        ],
                        nextOffset: null,
                        incomplete: false,
                        fresh: true,
                    },
                }),
            );
            await page.reload();
            // A Release is grouped under its derived Edition, which is not
            // chosen by hand.
            const release = page
                .getByRole('region', { name: 'Releases' })
                .getByRole('region', { name: 'Standard edition', exact: true })
                .locator('.release-row')
                .filter({ hasText: 'Derived release' });
            await release.waitFor();
            assert.equal(await release.getByLabel('Edition').count(), 0);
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
