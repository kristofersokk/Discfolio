import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page, Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';

type Answer = Parameters<Route['fulfill']>[0];

// A demo Library Album with several Releases.
const albumId = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const artistId = '00000000-0000-4000-8000-0000000000a1';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
);
const found = {
    contentType: 'image/png',
    headers: {
        'X-Artist-Image-Credit': encodeURIComponent(
            JSON.stringify({
                credit: null,
                license: 'Public domain',
                licenseUrl: null,
                sourceUrl:
                    'https://commons.wikimedia.org/wiki/File:Portrait.png',
            }),
        ),
    },
    body: pixel,
};
const missing = { status: 404 };
const failed = { status: 503, json: { error: 'Offline for now.' } };

const scrollTop = (page: Page) => page.evaluate(() => window.scrollY);

const hasFocus = (area: Locator) =>
    area.evaluate((element) => element === document.activeElement);

/** Presses the button with the keyboard, without scrolling to it first. */
async function pressWithKeyboard(page: Page, button: Locator) {
    await button.focus();
    const before = await scrollTop(page);
    await page.keyboard.press('Enter');
    return before;
}

/** Answers the matching requests, failing them until `recover` is called. */
async function failUntilRecovered(
    page: Page,
    pattern: string | RegExp,
    recovered?: Answer,
) {
    let offline = true;
    const held = heldRequests();
    let holding = false;
    await page.route(pattern, async (route) => {
        if (holding) await held.hold();
        if (offline) await route.fulfill(failed);
        else if (recovered) await route.fulfill(recovered);
        else await route.continue();
    });
    return {
        /** Holds the next answers, which then succeed. */
        recover: () => {
            offline = false;
            holding = true;
        },
        held: held.held,
        release: () => {
            holding = false;
            held.releaseAll();
        },
    };
}

/** Enough Albums that the page stays longer than the window. */
const discography = {
    albums: Array.from({ length: 12 }, (_, index) => ({
        id: `00000000-0000-4000-8000-0000000001${10 + index}`,
        title: `Album ${index + 1}`,
        artist: 'Portrait artist',
        credits: [{ id: artistId, name: 'Portrait artist', joinPhrase: '' }],
        year: '2001',
    })),
    ineligibleIds: [],
    nextOffset: null,
    total: 12,
};

/** Mocks an Artist, whose requests succeed. */
async function routeArtist(page: Page) {
    await page.route(`**/api/artists/${artistId}`, (route) =>
        route.fulfill({
            json: {
                id: artistId,
                name: 'Portrait artist',
                disambiguation: null,
                type: 'Person',
                country: null,
            },
        }),
    );
    await page.route(`**/api/artists/${artistId}/image`, (route) =>
        route.fulfill(missing),
    );
    await page.route(`**/api/artists/${artistId}/eligibility`, (route) =>
        route.fulfill({ json: { ineligibleIds: [], eligibleIds: [] } }),
    );
    await page.route(`**/api/artists/${artistId}/albums?*`, (route) =>
        route.fulfill({ json: discography }),
    );
}

/**
 * Retries a failed image with the keyboard and checks that its frame shows only
 * the Skeleton and keeps the focus while it loads, when it fails again, once it is shown or is missing,
 * and that a press without the focus moves none.
 */
async function checkImageFrame({
    page,
    pattern,
    url,
    ready,
    frameName,
    retryName,
    shown,
    missingName,
}: {
    page: Page;
    pattern: string;
    url: string;
    /** Shown when the page has the rest of its data. */
    ready: Locator;
    frameName: string;
    retryName: string;
    /** Finds the loaded image in the frame. */
    shown: (frame: Locator) => Locator;
    missingName: string;
}) {
    const held = heldRequests();
    let holding = false;
    let answer: Answer = failed;
    await page.route(pattern, async (route) => {
        if (holding) await held.hold();
        await route.fulfill(answer);
    });
    const frame = page
        .getByRole('group', { name: frameName, exact: true })
        .first();
    const retry = frame.getByRole('button', { name: retryName });
    const press = async (next: Answer) => {
        answer = next;
        holding = true;
        const before = await pressWithKeyboard(page, retry);
        await held.held();
        await retry.waitFor({ state: 'detached' });
        await frame.locator('[data-slot="skeleton"]').waitFor();
        assert.equal(await hasFocus(frame), true, 'focus while loading');
        assert.equal(await scrollTop(page), before, 'the page does not scroll');
        holding = false;
        held.releaseAll();
    };
    const failedPage = async () => {
        await ready.waitFor();
        await retry.waitFor();
    };

    await page.goto(url);
    await failedPage();
    // A frame taller than the window would scroll if focusing it did.
    await page.setViewportSize({ width: 1280, height: 120 });
    await press(failed);
    await retry.waitFor();
    assert.equal(await hasFocus(frame), true, 'focus after failing again');
    await press(found);
    await shown(frame).waitFor();
    assert.equal(await hasFocus(frame), true, 'focus once shown');

    answer = failed;
    await page.reload();
    await failedPage();
    await press(missing);
    await frame.getByRole('img', { name: missingName }).waitFor();
    assert.equal(await hasFocus(frame), true, 'focus when missing');

    // Safari does not focus a clicked button, for one.
    answer = failed;
    await page.reload();
    await failedPage();
    const elsewhere = page.getByRole('link').first();
    await elsewhere.focus();
    answer = found;
    await retry.evaluate((button: HTMLElement) => button.click());
    await shown(frame).waitFor();
    assert.equal(await hasFocus(elsewhere), true, 'focus elsewhere stays');
}

test(
    'each Retry on the Artist page moves the focus to the status line',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('retry-focus-artist', async (base, page) => {
            const line = page.locator('p.search-status');
            await page.setViewportSize({ width: 1280, height: 300 });
            for (const [name, pattern] of [
                ['Retry', `**/api/artists/${artistId}/albums?*`],
                ['Retry eligibility', `**/api/artists/${artistId}/eligibility`],
                ['Retry saved albums', '**/api/library'],
            ] as const)
                await t.test(name, async () => {
                    await page.unrouteAll();
                    await routeArtist(page);
                    const requests = await failUntilRecovered(page, pattern, {
                        json:
                            name === 'Retry'
                                ? discography
                                : name === 'Retry eligibility'
                                  ? { ineligibleIds: [], eligibleIds: [] }
                                  : [],
                    });
                    await page.goto(`${base}/artists/${artistId}`);
                    const retry = page.getByRole('button', {
                        name,
                        exact: true,
                    });
                    await retry.waitFor();
                    requests.recover();
                    const before = await pressWithKeyboard(page, retry);
                    await requests.held();
                    await retry.waitFor({ state: 'detached' });
                    assert.equal(await hasFocus(line), true);
                    assert.equal(await scrollTop(page), before);
                    requests.release();
                    await page.getByText('Discography complete.').waitFor();
                    assert.equal(await hasFocus(line), true);
                });
        }),
);

test(
    'a retried image keeps the focus in its frame',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('retry-focus-image', async (base, page) => {
            await t.test('Artist image', async () => {
                await routeArtist(page);
                await checkImageFrame({
                    page,
                    pattern: `**/api/artists/${artistId}/image`,
                    url: `${base}/artists/${artistId}`,
                    ready: page.getByText('Discography complete.'),
                    frameName: 'Portrait artist Artist image',
                    retryName: 'Retry Artist image',
                    shown: (frame) => frame.getByAltText('Portrait artist'),
                    missingName: 'Artist image missing',
                });
            });
            await page.unrouteAll();
            await t.test('Release cover', async () => {
                await page.goto(`${base}/albums/${albumId}`);
                const title = await page
                    .locator('.release-row h4')
                    .first()
                    .textContent();
                await checkImageFrame({
                    page,
                    pattern: '**/api/releases/*/artwork*',
                    url: `${base}/albums/${albumId}`,
                    ready: page.getByText('Releases loaded.'),
                    frameName: `${title} Release artwork`,
                    retryName: 'Retry artwork',
                    shown: (frame) =>
                        frame.getByAltText(`${title} Release front cover`),
                    missingName: 'Release cover missing',
                });
            });
            await page.unrouteAll();
            await t.test('Album artwork', () =>
                checkImageFrame({
                    page,
                    pattern: '**/api/albums/*/artwork*',
                    url: `${base}/albums/${albumId}`,
                    ready: page.getByText('Releases loaded.'),
                    frameName: 'Album artwork',
                    retryName: 'Retry artwork',
                    shown: (frame) =>
                        frame.locator(
                            'img.album-art-image:not(.album-art-preload)',
                        ),
                    missingName: 'Album cover missing',
                }),
            );
        }),
);

test(
    'every other Retry that goes away moves the focus to what replaces it',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('retry-focus-other', async (base, page) => {
            for (const { name, path, pattern, area, loaded } of [
                {
                    name: 'Library',
                    path: '/',
                    pattern: '**/api/library',
                    area: page.getByRole('group', { name: 'Library' }),
                    loaded: page.getByRole('list', { name: 'Library albums' }),
                },
                {
                    name: 'Wishlist',
                    path: '/wishlist',
                    pattern: '**/api/wishlist',
                    area: page.getByRole('group', { name: 'Wishlist' }),
                    loaded: page.getByRole('list', { name: 'Wishlist albums' }),
                },
                {
                    name: 'Album',
                    path: `/albums/${albumId}`,
                    pattern: `**/api/albums/${albumId}/editions`,
                    area: page.getByRole('group', {
                        name: 'Album',
                        exact: true,
                    }),
                    loaded: page.getByRole('heading', { level: 1 }),
                },
                {
                    name: 'Releases',
                    path: `/albums/${albumId}`,
                    pattern: `**/api/albums/${albumId}/releases*`,
                    area: page.getByRole('group', { name: 'Releases status' }),
                    loaded: page.locator('.release-row').first(),
                },
                {
                    name: 'Edition selections',
                    path: `/albums/${albumId}`,
                    pattern: `**/api/albums/${albumId}/selections`,
                    area: page.getByRole('group', {
                        name: 'Edition selections status',
                    }),
                    loaded: page
                        .getByRole('region', { name: 'Album details' })
                        .getByRole('button', { name: /^In Library/u }),
                },
            ])
                await t.test(name, async () => {
                    await page.unrouteAll();
                    const requests = await failUntilRecovered(page, pattern);
                    await page.goto(`${base}${path}`);
                    const retry = page.getByRole('button', {
                        name: 'Retry',
                        exact: true,
                    });
                    await retry.waitFor();
                    requests.recover();
                    await pressWithKeyboard(page, retry);
                    await requests.held();
                    await retry.waitFor({ state: 'detached' });
                    assert.equal(await hasFocus(area), true);
                    requests.release();
                    await loaded.waitFor();
                    assert.equal(await hasFocus(area), true);
                });
        }),
);
