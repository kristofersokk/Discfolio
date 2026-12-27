import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';
import { readBoxes } from './support/read-boxes.ts';
import { waitForServer } from './support/wait-for-server.ts';

async function openAlbumMenuItem(page: Page, name: string) {
    await page.getByLabel('Album actions').click();
    await page.getByRole('menuitem', { name }).click();
}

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
        const app = spawn(
            process.execPath,
            ['scripts/browser-test-server.mjs'],
            {
                windowsHide: true,
                env: {
                    ...process.env,
                    PORT: String(port),
                    NEXT_TELEMETRY_DISABLED: '1',
                    DISCFOLIO_CONFIG_DIR: directory,
                    DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                    DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                    TEMP: directory,
                    TMP: directory,
                },
                stdio: ['ignore', 'pipe', 'pipe'],
            },
        );
        let logs = '';
        for (const stream of [app.stdout, app.stderr])
            stream.on('data', (data: Buffer) => {
                logs += data.toString();
            });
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
                id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
                title: `Album ${n}`,
                artist: 'Artist',
                year: '2000',
                formats: ['cd'],
                credits: [{ id: null, name: 'Artist', joinPhrase: '' }],
            });
            const firstEdition = '00000000-0000-4000-8000-000000000091';
            const secondEdition = '00000000-0000-4000-8000-000000000092';
            let artworkRefreshAttempt = 0;
            // Holds the first replacement artwork until the test releases it.
            const replacement = Promise.withResolvers<void>();
            const albumArtworkQueries: string[] = [];
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            await page.route('**/api/**', (route) =>
                route.fulfill({ json: [] }),
            );
            await page.route(
                /\/api\/albums\/[^/]+\/artwork(?:\?.*)?$/u,
                async (route) => {
                    const url = new URL(route.request().url());
                    if (
                        url.pathname.includes(album(2).id) &&
                        route.request().resourceType() === 'fetch'
                    )
                        albumArtworkQueries.push(url.searchParams.toString());
                    if (
                        artworkRefreshAttempt === 1 &&
                        route.request().resourceType() !== 'other'
                    )
                        await replacement.promise;
                    if (
                        artworkRefreshAttempt === 2 &&
                        route.request().resourceType() === 'fetch'
                    ) {
                        await route.fulfill({ status: 503 });
                        return;
                    }
                    const color =
                        artworkRefreshAttempt === 0
                            ? '#287f71'
                            : artworkRefreshAttempt === 1
                              ? '#b65372'
                              : '#506bba';
                    await route.fulfill({
                        status: 200,
                        contentType: 'image/svg+xml',
                        headers: {
                            'cache-control': 'no-store',
                        },
                        body: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="${color}"/></svg>`,
                    });
                },
            );
            await page.route(/\/api\/(library|wishlist)$/u, (route) =>
                route.fulfill({
                    json: route.request().url().endsWith('library')
                        ? [
                              album(1),
                              {
                                  ...album(2),
                                  editionId: firstEdition,
                                  editionName: 'First edition',
                              },
                              {
                                  ...album(2),
                                  editionId: secondEdition,
                                  editionName: 'Second edition',
                              },
                          ]
                        : [
                              {
                                  ...album(2),
                                  editionId: firstEdition,
                                  editionName: 'First edition',
                              },
                              {
                                  ...album(2),
                                  editionId: secondEdition,
                                  editionName: 'Second edition',
                              },
                          ],
                }),
            );
            await page.route('**/api/albums/*/editions', (route) =>
                route.fulfill({ json: { album: album(2), editions: [] } }),
            );
            await page.route('**/api/albums/*/selections', (route) =>
                route.fulfill({
                    json: {
                        hasLibrary: true,
                        hasWishlist: false,
                        libraryReleaseIds: [],
                        libraryReleaseCopyCounts: [],
                        wishlistReleaseIds: [],
                        editions: [
                            {
                                id: firstEdition,
                                kind: 'standard',
                                name: 'Standard edition',
                                derivedName: 'Standard edition',
                                formats: [],
                                libraryFormats: ['cd'],
                                wishlistFormats: null,
                                libraryCopyCount: 1,
                                libraryCount: 1,
                                wishlistCount: 0,
                            },
                        ],
                    },
                }),
            );
            await page.route('**/api/albums/*/refresh', async (route) => {
                artworkRefreshAttempt += 1;
                await route.fulfill({
                    json: { incomplete: false, retryable: false, next: null },
                });
            });
            await page.route('**/api/albums/search?*', (route) =>
                route.fulfill({
                    json: { albums: [album(1), album(2)], nextOffset: null },
                }),
            );
            const artistId = '00000000-0000-4000-8000-000000000090';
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
            await waitForServer(base, app, { logs: () => logs });
            await page.goto(base);
            const groupedCard = page
                .locator('.collection-card')
                .filter({ hasText: 'Album 2' });
            await groupedCard.locator('.album-art img').waitFor();
            const cardArtwork = await groupedCard
                .locator('.album-art img')
                .getAttribute('src');
            assert.ok(cardArtwork);
            assert.equal(
                albumArtworkQueries.some((query) =>
                    new URLSearchParams(query).has('edition'),
                ),
                false,
                'grouped Album artwork must not choose one of its Editions',
            );
            await page.getByRole('link', { name: /Album 2 Artist/u }).click();
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            const editionCard = page
                .locator('.edition-card')
                .filter({ hasText: 'Standard' });
            const editionActions = [
                editionCard.getByRole('button', {
                    name: /Standard edition .* Library/u,
                }),
                editionCard.getByRole('button', {
                    name: /Standard edition .* Wishlist/u,
                }),
                editionCard.getByRole('button', {
                    name: 'Standard edition actions',
                }),
            ] as const;
            const boxes = await readBoxes(...editionActions);
            assert.ok(boxes.every((box) => box !== null));
            assert.ok(
                boxes.every(
                    (box) =>
                        Math.abs(
                            box!.y +
                                box!.height / 2 -
                                (boxes[0]!.y + boxes[0]!.height / 2),
                        ) <= 1,
                ),
                'Edition actions should share a row',
            );
            const albumArtwork = page
                .locator('.album-detail .album-art img')
                .first();
            await albumArtwork.waitFor();
            assert.equal(
                await albumArtwork.getAttribute('src'),
                cardArtwork,
                'Album navigation must retain the exact artwork shown on its grouped card',
            );
            assert.doesNotMatch(
                (await albumArtwork.getAttribute('class')) ?? '',
                /is-entering/u,
                'cached artwork should remain visually continuous during navigation',
            );
            await page.evaluate(
                () =>
                    delete document.documentElement.dataset
                        .transitionAnimations,
            );
            await page.getByRole('link', { name: 'Back' }).click();
            await groupedCard.locator('.album-art img').waitFor();
            await page.waitForFunction(
                () =>
                    document.documentElement.dataset.transitionAnimations !==
                    undefined,
            );
            assert.match(
                (await page
                    .locator('html')
                    .getAttribute('data-transition-animations')) ?? '',
                /view-transition-new\(album-00000000-0000-4000-8000-000000000002\)/u,
                'returning to the Library should share the displayed artwork',
            );
            assert.equal(
                await groupedCard.locator('.album-art img').getAttribute('src'),
                cardArtwork,
            );
            await page.getByRole('link', { name: /Album 2 Artist/u }).click();
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            const previousImage = await albumArtwork.getAttribute('src');
            assert.ok(previousImage);
            const refreshArtwork = page.waitForRequest((request) => {
                const url = new URL(request.url());
                return (
                    url.pathname.endsWith('/artwork') &&
                    url.pathname.includes(album(2).id) &&
                    request.resourceType() === 'fetch'
                );
            });
            await openAlbumMenuItem(page, 'Refresh album metadata');
            await refreshArtwork;
            assert.equal(
                await page
                    .locator('.album-detail .album-art-image')
                    .first()
                    .getAttribute('src'),
                previousImage,
                'the currently displayed artwork must remain while a replacement is delayed',
            );
            replacement.resolve();
            await page.waitForFunction((previous) => {
                const images = [
                    ...document.querySelectorAll<HTMLImageElement>(
                        '.album-detail .album-art-image',
                    ),
                ];
                return (
                    images.some((image) =>
                        image.classList.contains('is-leaving'),
                    ) &&
                    images.some((image) =>
                        image.classList.contains('is-entering'),
                    ) &&
                    images.some((image) => image.src !== previous)
                );
            }, previousImage);
            await page.waitForFunction(
                () =>
                    !document.querySelector(
                        '.album-detail .album-art-image.is-leaving',
                    ),
            );
            await openAlbumMenuItem(page, 'Refresh album metadata');
            await page
                .locator('.album-detail .album-hero')
                .getByRole('alert')
                .filter({ hasText: 'Artwork could not be loaded.' })
                .waitFor();
            assert.equal(
                await page.locator('.album-detail .album-art-image').count(),
                0,
                'a failed replacement must not leave the prior artwork visible as current',
            );
            const dialog = page.locator('.format-dialog');
            await page
                .getByRole('button', {
                    name: 'Add Standard edition to Wishlist',
                })
                .click();
            await dialog.waitFor();
            assert.notEqual(
                await dialog.evaluate(
                    (element) => getComputedStyle(element).transitionDuration,
                ),
                '0s',
                'dialog entry should transition',
            );
            assert.notEqual(
                await page
                    .locator('.format-dialog-backdrop')
                    .evaluate(
                        (element) =>
                            getComputedStyle(element).transitionDuration,
                    ),
                '0s',
                'dialog backdrop should transition',
            );
            // Found and read in one step, started before the click: the closing
            // dialog can be gone before a second step reads it.
            const exitDuration = page.waitForFunction(() => {
                const closing = document.querySelector(
                    '.format-dialog[data-ending-style]',
                );
                return closing && getComputedStyle(closing).transitionDuration;
            });
            await dialog.getByRole('button', { name: 'Close' }).click();
            assert.notEqual(
                await (await exitDuration).jsonValue(),
                '0s',
                'dialog exit should transition',
            );
            await dialog.waitFor({ state: 'detached' });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await openAlbumMenuItem(page, 'Refresh album metadata');
            const currentArtwork = page.locator(
                '.album-hero .album-art-image:not(.album-art-preload)',
            );
            await currentArtwork.waitFor();
            await page.waitForFunction(() => {
                const image = document.querySelector<HTMLImageElement>(
                    '.album-hero .album-art-image:not(.album-art-preload)',
                );
                return image?.complete && image.naturalWidth > 0;
            });
            const previousReducedMotionArtwork =
                await currentArtwork.getAttribute('src');
            assert.ok(previousReducedMotionArtwork);
            await openAlbumMenuItem(page, 'Refresh album metadata');
            await page.waitForFunction((previous) => {
                const image = document.querySelector<HTMLImageElement>(
                    '.album-hero .album-art-image:not(.album-art-preload)',
                );
                return (
                    image?.src !== previous &&
                    image?.complete &&
                    image.naturalWidth > 0
                );
            }, previousReducedMotionArtwork);
            assert.equal(
                await page
                    .locator('.album-hero .album-art-image.is-entering')
                    .count(),
                0,
                'artwork changes should not crossfade when reduced motion is enabled',
            );
            assert.equal(
                await page
                    .locator('.album-hero .album-art-image.is-leaving')
                    .count(),
                0,
                'old artwork should not animate away when reduced motion is enabled',
            );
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
                /view-transition-group\(album-00000000-0000-4000-8000-000000000002\)/u,
            );
            assert.match(
                animations ?? '',
                /view-transition-old\(album-00000000-0000-4000-8000-000000000002\)/u,
            );
            assert.match(
                animations ?? '',
                /view-transition-new\(album-00000000-0000-4000-8000-000000000002\)/u,
            );
            assert.doesNotMatch(
                animations ?? '',
                /view-transition-group\(album-00000000-0000-4000-8000-000000000001\)/u,
            );
            assert.match(
                animations ?? '',
                /view-transition-group\(page-content\)/u,
            );
            const viewport = page.viewportSize();
            assert.ok(viewport);
            await page.setViewportSize({ width: viewport.width, height: 480 });
            await page.goto(`${base}/artists/${artistId}`);
            const artistAlbumLink = page.getByRole('link', {
                name: 'Album 2',
                exact: true,
            });
            await artistAlbumLink.scrollIntoViewIfNeeded();
            assert.ok(
                (await page.evaluate(() => window.scrollY)) > 0,
                'the Artist page must be scrolled to reach the clicked Album',
            );
            await artistAlbumLink.click();
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            await page.evaluate(
                () =>
                    delete document.documentElement.dataset
                        .transitionAnimations,
            );
            await page.getByRole('link', { name: 'Back' }).click();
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
                /view-transition-old\(album-00000000-0000-4000-8000-000000000002\)/u,
            );
            assert.match(
                backAnimations ?? '',
                /view-transition-new\(album-00000000-0000-4000-8000-000000000002\)/u,
                'returning to a scrolled Artist page should share the displayed artwork',
            );
            await page.setViewportSize(viewport);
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
                /view-transition-old\(album-00000000-0000-4000-8000-000000000002\)/u,
            );
            assert.match(
                searchAnimations ?? '',
                /view-transition-new\(album-00000000-0000-4000-8000-000000000002\)/u,
            );
            await page.evaluate(
                () =>
                    delete document.documentElement.dataset
                        .transitionAnimations,
            );
            await page.getByRole('link', { name: 'Back' }).click();
            await page.getByRole('heading', { name: 'Search music' }).waitFor();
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
            await page
                .getByRole('button', {
                    name: 'Add Standard edition to Wishlist',
                })
                .click();
            assert.equal(
                await page
                    .locator('.format-dialog')
                    .evaluate(
                        (element) =>
                            getComputedStyle(element).transitionDuration,
                    ),
                '0s',
            );
            assert.equal(
                await page
                    .locator('.format-dialog-backdrop')
                    .evaluate(
                        (element) =>
                            getComputedStyle(element).transitionDuration,
                    ),
                '0s',
            );
            await page
                .locator('.format-dialog')
                .getByRole('button', { name: 'Close' })
                .click();
            await page.locator('.format-dialog').waitFor({ state: 'detached' });
            await page.goto(base);
            await page.evaluate(() => {
                Object.defineProperty(document, 'startViewTransition', {
                    value: undefined,
                    configurable: true,
                });
            });
            await page.getByRole('link', { name: /Album 2 Artist/u }).click();
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            await page.getByRole('link', { name: 'Back' }).click();
            await page.getByRole('heading', { name: 'Library' }).waitFor();
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await page.goto(`${base}/wishlist`);
            await page.setViewportSize({ width: 320, height: 800 });
            const wishlistCard = page
                .locator('.collection-card')
                .filter({ hasText: 'Album 2' });
            await wishlistCard.locator('.album-art img').waitFor();
            const wishlistArtwork = await wishlistCard
                .locator('.album-art img')
                .getAttribute('src');
            await wishlistCard
                .getByRole('link', { name: /Album 2 Artist/u })
                .focus();
            await page.keyboard.press('Enter');
            await page.getByRole('heading', { name: 'Album 2' }).waitFor();
            assert.equal(
                await albumArtwork.getAttribute('src'),
                wishlistArtwork,
            );
            await page.waitForFunction(
                () =>
                    document.documentElement.dataset.transitionAnimations !==
                    undefined,
            );
            assert.match(
                (await page
                    .locator('html')
                    .getAttribute('data-transition-animations')) ?? '',
                /view-transition-new\(album-00000000-0000-4000-8000-000000000002\)/u,
            );
            const narrowCard = page
                .locator('.edition-card')
                .filter({ hasText: 'Standard' });
            // The approved design (18/02) makes the collection actions 32 px.
            for (const action of [
                narrowCard.getByRole('button', {
                    name: /Standard edition .* Library/u,
                }),
                narrowCard.getByRole('button', {
                    name: /Standard edition .* Wishlist/u,
                }),
                narrowCard.getByRole('button', {
                    name: 'Standard edition actions',
                }),
            ]) {
                const box = await action.boundingBox();
                assert.ok(
                    box &&
                        box.width >= 32 &&
                        box.height >= 32 &&
                        box.x >= 0 &&
                        box.x + box.width <= 320,
                );
            }
            await narrowCard
                .getByRole('button', { name: 'Standard edition actions' })
                .focus();
            await page.keyboard.press('Enter');
            await page
                .getByRole('menuitem', { name: 'View metadata' })
                .waitFor();
            await page.keyboard.press('Escape');
            await page.evaluate(
                () =>
                    delete document.documentElement.dataset
                        .transitionAnimations,
            );
            await page.getByRole('link', { name: 'Back' }).click();
            await wishlistCard.locator('.album-art img').waitFor();
            assert.equal(
                await wishlistCard
                    .locator('.album-art img')
                    .getAttribute('src'),
                wishlistArtwork,
            );
            await page.waitForFunction(
                () =>
                    document.documentElement.dataset.transitionAnimations !==
                    undefined,
            );
            assert.match(
                (await page
                    .locator('html')
                    .getAttribute('data-transition-animations')) ?? '',
                /view-transition-new\(album-00000000-0000-4000-8000-000000000002\)/u,
            );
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
