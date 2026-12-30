import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
    chromium,
    type Browser,
    type Locator,
    type Page,
    type Route,
} from 'playwright';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { Migration001CreateSchema } from '@migrations/001-create-schema';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { register } from 'tsx/esm/api';
import { fitsWindow } from './support/fits-window.ts';
import { nextFrames } from './support/next-frames.ts';
import { requestDelay } from './support/request-delay.ts';
import { heldRequests } from './support/held-requests.ts';
import { readUntil } from './support/read-until.ts';
import { assertFilterRow } from './support/filter-row.ts';
import { readBoxes } from './support/read-boxes.ts';
import { waitForServer } from './support/wait-for-server.ts';

register();
const { Skeleton } = await import('@/components/atoms/skeleton');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const id = (number: number) =>
    `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const group = (
    number: number,
    title: string,
    extra: Record<string, unknown> = {},
) => ({
    id: id(number),
    title,
    'primary-type': 'Album',
    'first-release-date': '2000-10-02',
    'artist-credit': [{ artist: { id: id(90), name: 'Radiohead' } }],
    count: 1,
    releases: [{ status: 'Official' }],
    ...extra,
});
const groups = [
    group(1, 'Kid A'),
    group(2, 'Kid A', { releases: [{ status: 'Bootleg' }] }),
    group(3, 'Live album', { 'secondary-types': ['Live'] }),
    group(4, 'Compilation', { 'secondary-types': ['Compilation'] }),
    group(5, 'Pseudo only', { releases: [{ status: 'Pseudo-Release' }] }),
    group(6, 'Uncertain album', {
        count: 2,
        releases: [{ status: 'Pseudo-Release' }],
        'first-release-date': null,
    }),
    group(7, 'An EP', { 'primary-type': 'EP' }),
    group(8, 'A single', { 'primary-type': 'Single' }),
    group(9, 'Unofficial album', { releases: [{ status: 'Promotion' }] }),
    group(10, 'Another album'),
];

const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);
const editionPixel = Buffer.concat([pixel, Buffer.from('edition')]);

async function listen(server: Server): Promise<number> {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    return address.port;
}

async function freePort(): Promise<number> {
    const server = createServer();
    const port = await listen(server);
    await new Promise<void>((resolveClose, reject) =>
        server.close((error) => (error ? reject(error) : resolveClose())),
    );
    return port;
}

async function stopApp(child: ChildProcess, logs: () => string) {
    if (child.exitCode !== null || child.signalCode !== null)
        throw new Error(`Test application already exited:\n${logs()}`);
    const exited = once(child, 'exit');
    if (!child.kill()) throw new Error('Could not stop test application');
    try {
        await Promise.race([
            exited,
            once(AbortSignal.timeout(10_000), 'abort').then(() => {
                throw new Error(`Test application did not exit:\n${logs()}`);
            }),
        ]);
        if (child.exitCode !== 0 && child.signalCode !== 'SIGTERM')
            throw new Error(`Test application failed to stop:\n${logs()}`);
    } catch (error) {
        if (child.exitCode === null && child.signalCode === null) {
            if (!child.kill('SIGKILL'))
                throw new Error('Could not kill test application', {
                    cause: error,
                });
            await exited;
        }
        throw error;
    }
}

async function visible(
    page: Page,
    role: 'heading' | 'link' | 'button',
    name: string,
) {
    const matches = page
        .getByRole(role, { name, exact: true })
        .filter({ visible: true });
    const locator = role === 'heading' ? matches.first() : matches;
    await locator.waitFor({ state: 'visible', timeout: 20_000 });
    return locator;
}

// A visible image may still be loading; wait until it has loaded or failed.
/**
 * Whether the image shows a loaded picture within the timeout. The locator is
 * resolved again on every check, because the artwork transition can replace
 * the element or its source after it first appears.
 */
async function imageLoads(image: Locator, timeout = 10_000): Promise<boolean> {
    return readUntil(
        () =>
            image
                .evaluate(
                    (element: HTMLImageElement) =>
                        element.complete && element.naturalWidth > 0,
                    undefined,
                    { timeout: 1_000 },
                )
                .catch(() => false),
        (loaded) => loaded,
        timeout,
    );
}

/**
 * The Skeletons in `scope` without those of Album artwork, which loads on its
 * own timing.
 */
function contentSkeletons(scope: Page | Locator) {
    return scope.locator(
        ':not([data-slot="album-artwork"]) > [data-slot="skeleton"]',
    );
}

/**
 * Asserts that the text is in the page for screen readers but takes up no
 * visible space, like the visually hidden loading status of a Skeleton.
 */
async function assertVisuallyHidden(text: Locator) {
    const box = await text.boundingBox();
    assert.ok(box === null || (box.width <= 1 && box.height <= 1));
}

/** Waits until both halves of a search have their results. */
async function searchesDone(page: Page) {
    await page.waitForFunction(
        () =>
            !document.querySelector('.search-result-section[aria-busy="true"]'),
    );
}

async function openAlbumActions(page: Page) {
    await page.getByLabel('Album actions').click();
}

async function openAlbumMenuItem(page: Page, name: string) {
    await openAlbumActions(page);
    await page.getByRole('menuitem', { name }).click();
}

async function openStandard(
    page: Page,
    list: 'Library' | 'Wishlist',
): Promise<Locator> {
    const activeDialog = page.getByRole('dialog');
    if (await activeDialog.isVisible()) {
        const closing = await activeDialog
            .waitFor({ state: 'hidden', timeout: 500 })
            .then(() => true)
            .catch(() => false);
        if (!closing) {
            // On a busy machine the dialog may still be closing by itself, and
            // take its button away during the click. Only its staying open is a
            // failure, which the wait below reports.
            await activeDialog
                .getByRole('button', { name: 'Close' })
                .click({ timeout: 5000 })
                .catch(() => undefined);
            await activeDialog.waitFor({ state: 'hidden' });
        }
    }
    // Release discovery derives the Standard edition the dialog offers.
    await page
        .getByRole('region', { name: 'Editions', exact: true })
        .getByRole('heading', { name: 'Standard edition', exact: true })
        .waitFor();
    await openAlbumActions(page);
    await page
        .getByRole('menuitem', {
            name: new RegExp(`^(Manage|Edit) ${list}$`, 'u'),
        })
        .click();
    await activeDialog.waitFor({ state: 'visible' });
    const standard = activeDialog.getByLabel('Standard edition', {
        exact: true,
    });
    if (!(await standard.isChecked())) await standard.check();
    return activeDialog;
}

async function openEditionSelections(
    page: Page,
    list: 'Library' | 'Wishlist',
): Promise<Locator> {
    const activeDialog = page.getByRole('dialog');
    if (await activeDialog.isVisible()) {
        await activeDialog.getByRole('button', { name: 'Close' }).click();
        await activeDialog.waitFor({ state: 'hidden' });
    }
    // Release discovery derives the Editions the dialog offers.
    await page
        .getByRole('region', { name: 'Editions', exact: true })
        .getByRole('heading', { name: 'Standard edition', exact: true })
        .waitFor();
    await openAlbumActions(page);
    await page.getByRole('menuitem', { name: `Manage ${list}` }).click();
    const dialog = page.getByRole('dialog', { name: `${list} Editions` });
    await dialog.waitFor({ state: 'visible' });
    return dialog;
}

async function waitForNavigationCount(
    page: Page,
    list: 'library' | 'wishlist',
    text: string,
) {
    await page.waitForFunction(
        ({ list, text }) =>
            document.getElementById(`navigation-${list}-count-description`)
                ?.textContent === text,
        { list, text },
    );
}

test(
    'Library and Wishlist display accessible responsive album grids',
    { timeout: 90_000 },
    async () => {
        const directory = await mkdtemp(join(tmpdir(), 'discfolio-grid-'));
        let child: ChildProcess | undefined;
        let browser: Browser | undefined;
        let logs = '';
        try {
            const port = await freePort();
            const base = `http://127.0.0.1:${port}`;
            child = spawn(
                process.execPath,
                [join(root, 'scripts', 'browser-test-server.mjs')],
                {
                    windowsHide: true,
                    cwd: root,
                    env: {
                        ...process.env,
                        PORT: String(port),
                        DISCFOLIO_CONFIG_DIR: join(directory, 'config'),
                        DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                        DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                        NEXT_TELEMETRY_DISABLED: '1',
                    },
                    stdio: ['ignore', 'pipe', 'pipe'],
                },
            );
            child.stdout?.on('data', (chunk: Buffer) => {
                logs += chunk.toString();
            });
            child.stderr?.on('data', (chunk: Buffer) => {
                logs += chunk.toString();
            });
            await waitForServer(base, child, { logs: () => logs });
            browser = await chromium.launch();
            const page = await browser.newPage({
                viewport: { width: 1280, height: 900 },
            });
            const album = (number: number, title: string) => ({
                id: id(number),
                title,
                artist: 'Radiohead',
                year: '2000',
                credits: [{ id: id(90), name: 'Radiohead', joinPhrase: '' }],
                formats: ['cd'],
                dateAdded:
                    number === 10
                        ? '2026-03-03T10:00:00.000Z'
                        : number === 1
                          ? '2026-03-02T10:00:00.000Z'
                          : null,
            });
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            await page.route('**/api/**', (route) =>
                route.fulfill({ status: 503, json: { error: 'Offline' } }),
            );
            await page.route(`**/api/library/${id(1)}`, (route) =>
                route.fulfill({ json: album(1, 'Kid A') }),
            );
            await page.route(`**/api/wishlist/${id(1)}`, (route) =>
                route.fulfill({ json: null }),
            );
            await page.route(`**/api/albums/${id(1)}/editions`, (route) =>
                route.fulfill({
                    json: { album: album(1, 'Kid A'), editions: [] },
                }),
            );
            await page.route(`**/api/albums/${id(1)}/selections`, (route) =>
                route.fulfill({
                    json: {
                        hasLibrary: true,
                        hasWishlist: false,
                        editions: [
                            {
                                id: '10000000-0000-4000-8000-000000000101',
                                kind: 'standard',
                                name: 'Standard edition',
                                derivedName: 'Standard edition',
                                formats: [],
                                libraryFormats: ['cd'],
                                libraryCopyCount: 1,
                                wishlistFormats: null,
                            },
                        ],
                    },
                }),
            );
            let state: 'loading' | 'error' | 'empty' | 'data' = 'data';
            let releaseLoad = () => {};
            let loadStarted = () => {};
            await page.route('**/api/albums/*/artwork?*', (route) =>
                route.fulfill({ contentType: 'image/png', body: pixel }),
            );
            await page.route(/\/api\/(library|wishlist)$/u, async (route) => {
                if (state === 'loading')
                    await new Promise<void>((resolveLoad) => {
                        releaseLoad = resolveLoad;
                        loadStarted();
                    });
                if (state === 'error') {
                    await route.fulfill({
                        status: 500,
                        json: { error: 'List unavailable. Please retry.' },
                    });
                } else {
                    const wishlist = route.request().url().endsWith('wishlist');
                    await route.fulfill({
                        json:
                            state === 'empty'
                                ? []
                                : [
                                      album(10, 'Another album'),
                                      {
                                          ...album(1, 'Kid A'),
                                          formats: wishlist
                                              ? []
                                              : ['vinyl', 'cd'],
                                          ...(wishlist
                                              ? {}
                                              : { hasUnknownFormat: true }),
                                      },
                                      {
                                          ...album(1, 'Kid A'),
                                          editionId:
                                              '10000000-0000-4000-8000-000000000100',
                                          editionName: 'Deluxe',
                                          formats: ['digital'],
                                      },
                                      {
                                          ...album(
                                              11,
                                              'AnExtraordinarilyLongUnbrokenAlbumTitleToTestNarrowScreens',
                                          ),
                                          artist: 'AnExtraordinarilyLongUnbrokenArtistName',
                                          formats: ['digital'],
                                          credits: [
                                              {
                                                  id: id(91),
                                                  name: 'AnExtraordinarilyLongUnbrokenArtistName',
                                                  joinPhrase: '',
                                              },
                                          ],
                                      },
                                  ],
                    });
                }
            });
            await page.setViewportSize({ width: 320, height: 800 });
            await page.goto(base);
            const navigation = page.getByRole('navigation', {
                name: 'Main navigation',
            });
            await navigation
                .getByRole('link', {
                    name: 'Library',
                    description: '3 albums',
                })
                .waitFor();
            await navigation
                .getByRole('link', {
                    name: 'Wishlist',
                    description: '3 albums',
                })
                .waitFor();
            await navigation
                .getByRole('link', { name: 'Library' })
                .getByText('3', { exact: true })
                .waitFor();
            await navigation
                .getByRole('link', { name: 'Wishlist' })
                .getByText('3', { exact: true })
                .waitFor();
            // Loaded counts replace the Skeleton pills.
            for (const name of ['Library', 'Wishlist']) {
                const link = navigation.getByRole('link', { name });
                assert.equal(await link.getAttribute('aria-busy'), null);
                assert.equal(
                    await link.locator('[data-slot="skeleton"]').count(),
                    0,
                );
            }
            for (const name of ['Library', 'Wishlist', 'Search']) {
                assert.equal(
                    await navigation
                        .getByRole('link', { name, exact: true })
                        .isVisible(),
                    true,
                );
            }
            assert.equal(
                await navigation
                    .getByRole('link', { name: 'Library' })
                    .getAttribute('aria-current'),
                'page',
            );
            await navigation.getByRole('link', { name: 'Wishlist' }).focus();
            assert.equal(
                await navigation
                    .getByRole('link', { name: 'Wishlist' })
                    .evaluate((link) => getComputedStyle(link).outlineStyle),
                'solid',
            );
            await page.keyboard.press('Enter');
            await visible(page, 'heading', 'Wishlist');
            assert.equal(
                await navigation
                    .getByRole('link', { name: 'Wishlist' })
                    .getAttribute('aria-current'),
                'page',
            );
            for (const width of [320, 768, 1280]) {
                await page.setViewportSize({ width, height: 900 });
                for (const name of ['Library', 'Wishlist', 'Search']) {
                    assert.equal(
                        await navigation
                            .getByRole('link', { name, exact: true })
                            .isVisible(),
                        true,
                    );
                }
                assert.equal(await fitsWindow(page), true);
            }
            const contrast = await navigation
                .getByRole('link', { name: 'Wishlist' })
                .evaluate((link) => {
                    // The active link is tinted, so its colours are read
                    // as painted over the sidebar behind it.
                    const canvas = document.createElement('canvas');
                    canvas.width = 1;
                    canvas.height = 1;
                    const context = canvas.getContext('2d')!;
                    const luminance = (...colors: string[]) => {
                        for (const color of colors) {
                            context.fillStyle = color;
                            context.fillRect(0, 0, 1, 1);
                        }
                        const [red, green, blue] = [
                            ...context.getImageData(0, 0, 1, 1).data,
                        ].map((channel) => {
                            const value = channel / 255;
                            return value <= 0.04045
                                ? value / 12.92
                                : ((value + 0.055) / 1.055) ** 2.4;
                        });
                        return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
                    };
                    const style = getComputedStyle(link);
                    const panel = getComputedStyle(
                        link.closest('nav')!.parentElement!,
                    ).backgroundColor;
                    const text = luminance(style.color);
                    const background = luminance(panel, style.backgroundColor);
                    return (
                        (Math.max(text, background) + 0.05) /
                        (Math.min(text, background) + 0.05)
                    );
                });
            assert.ok(contrast >= 4.5);
            await page.setViewportSize({ width: 320, height: 900 });
            await page.evaluate(() => {
                document.body.style.zoom = '2';
            });
            assert.equal(await fitsWindow(page), true);
            await page.evaluate(() => {
                document.body.style.zoom = '';
            });
            for (const [path, list] of [
                ['/?sort=dateAdded', 'Library'],
                ['/wishlist?sort=dateAdded', 'Wishlist'],
            ] as const) {
                await page.setViewportSize({ width: 1280, height: 900 });
                state = 'loading';
                const pendingLoad = new Promise<void>((resolveLoad) => {
                    loadStarted = resolveLoad;
                });
                await page.goto(`${base}${path}`);
                await navigation
                    .getByRole('link', {
                        name: list,
                        description: 'Loading count',
                    })
                    .waitFor();
                // While the list is held, the navigation count is a
                // Skeleton pill, and the grid is Skeleton cards in a busy
                // region that announces the load only to screen readers.
                const navigationLink = navigation.getByRole('link', {
                    name: list,
                });
                assert.equal(
                    await navigationLink.getAttribute('aria-busy'),
                    'true',
                );
                assert.equal(
                    await navigationLink
                        .locator('[data-slot="skeleton"]')
                        .isVisible(),
                    true,
                );
                assert.equal(await navigationLink.getByText('…').count(), 0);
                const loadingRegion = page
                    .locator('main [aria-busy="true"]')
                    .filter({ has: page.getByRole('status') });
                await loadingRegion
                    .getByRole('status')
                    .getByText(`Loading ${list}...`)
                    .waitFor({ state: 'attached' });
                await assertVisuallyHidden(
                    loadingRegion.getByText(`Loading ${list}...`),
                );
                assert.ok(
                    (await loadingRegion
                        .locator('[data-slot="skeleton"]')
                        .filter({ visible: true })
                        .count()) >= 6,
                );
                await pendingLoad;
                state = 'data';
                releaseLoad();
                const cards = page
                    .getByRole('list', { name: `${list} albums` })
                    .getByRole('listitem');
                await cards.nth(2).waitFor();
                assert.equal(await cards.count(), 3);
                assert.equal(await loadingRegion.count(), 0);
                // Only artwork that is still loading keeps its Skeleton.
                assert.equal(
                    await contentSkeletons(page.locator('main')).count(),
                    0,
                );

                const format = list === 'Wishlist' ? 'vinyl' : 'unknown';
                await page.goto(
                    `${base}${list === 'Wishlist' ? '/wishlist' : '/'}?format=${format}&sort=dateAdded`,
                );
                const matchingCards = page
                    .getByRole('list', { name: `${list} albums` })
                    .getByRole('listitem');
                await matchingCards.first().waitFor();
                assert.equal(await matchingCards.count(), 1);
                await page
                    .getByRole('status')
                    .getByText('Showing 1 of 3 albums')
                    .waitFor();
                await page.reload();
                await matchingCards.first().waitFor();
                assert.equal(await matchingCards.count(), 1);
                await page.getByText('All', { exact: true }).click();
                await page.waitForURL(`${base}${path}`);
                await cards.nth(2).waitFor();
                const filterLabel = `Filter ${list}`;
                await assertFilterRow(page, {
                    label: filterLabel,
                    placeholder: 'Album, artist, or edition',
                });
                const search = page.getByLabel(filterLabel);
                await search.fill('deluxe');
                await cards.nth(1).waitFor({ state: 'detached' });
                assert.equal(await cards.count(), 1);
                assert.match(await cards.first().innerText(), /Deluxe/u);
                await page.reload();
                await cards.first().waitFor();
                await cards.nth(1).waitFor({ state: 'detached' });
                assert.equal(await cards.count(), 1);
                await search.fill('');
                await page.waitForURL(`${base}${path}`);
                await cards.nth(2).waitFor();
                const listAlbumLink = cards.first().getByRole('link').first();
                const albumUrl = new URL(
                    (await listAlbumLink.getAttribute('href')) ?? '',
                    base,
                );
                assert.equal(albumUrl.searchParams.get('returnTo'), path);
                await listAlbumLink.click();
                const back = page.getByRole('link', { name: 'Back' });
                await back.waitFor();
                assert.equal(
                    new URL((await back.getAttribute('href')) ?? '', base).href,
                    new URL(path, base).href,
                );
                await back.click();
                await page.waitForURL(`${base}${path}`);
                await cards.nth(2).waitFor();
                const firstCard = cards.first().locator('.album-card');
                await page.emulateMedia({ reducedMotion: 'no-preference' });
                assert.ok(
                    Number.parseFloat(
                        await firstCard.evaluate(
                            (card) => getComputedStyle(card).transitionDuration,
                        ),
                    ) > 0,
                );
                await page.emulateMedia({ reducedMotion: 'reduce' });
                assert.equal(
                    await firstCard.evaluate(
                        (card) => getComputedStyle(card).transitionDuration,
                    ),
                    '0s',
                );
                await page.emulateMedia({ reducedMotion: 'no-preference' });
                assert.match(
                    await cards.nth(0).innerText(),
                    list === 'Wishlist'
                        ? /Another album.*Radiohead.*2000.*Standard · CD/su
                        : /Another album.*Radiohead.*2000.*Standard · CD/su,
                );
                assert.match(
                    await cards.nth(1).innerText(),
                    wishlistFormat(list),
                );
                assert.match(
                    await cards.nth(2).innerText(),
                    /AnExtraordinarilyLongUnbrokenAlbumTitle.*AnExtraordinarilyLongUnbrokenArtistName/su,
                );
                const artwork = cards.first().locator('img');
                await artwork.waitFor();
                assert.equal(await artwork.getAttribute('alt'), '');
                const image = await artwork.boundingBox();
                assert.ok(image);
                assert.ok(Math.abs(image.width - image.height) < 1);
                for (const width of [1280, 768, 320]) {
                    await page.setViewportSize({ width, height: 900 });
                    const [first, second] = await readBoxes(
                        cards.nth(0),
                        cards.nth(1),
                    );
                    assert.ok(first && second);
                    assert.equal(first.y, second.y);
                    assert.ok(second.x > first.x);
                    assert.equal(await fitsWindow(page), true);
                }
                await page.evaluate(() => {
                    document.body.style.zoom = '2';
                });
                assert.equal(await fitsWindow(page), true);
                await page.evaluate(() => {
                    document.body.style.zoom = '';
                });
                const albumLink = cards
                    .nth(1)
                    .getByRole('link', { name: /Kid A/u });
                await cards.nth(1).locator('.album-art').click();
                await page.waitForURL(`**/albums/${id(1)}?*`);
                await visible(page, 'heading', 'Kid A');
                await page
                    .getByText('In your Library', { exact: true })
                    .waitFor();
                await openAlbumActions(page);
                await page
                    .getByRole('menuitem', { name: 'Manage Library' })
                    .click();
                const owned = page.getByRole('dialog', {
                    name: 'Library Editions',
                });
                await owned.waitFor();
                const ownedCd = owned.getByLabel('CD', { exact: true });
                await page.waitForFunction(
                    () =>
                        document.activeElement?.getAttribute('type') ===
                        'checkbox',
                );
                assert.equal(
                    await owned
                        .getByLabel('Standard edition', { exact: true })
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                await ownedCd.uncheck();
                await page
                    .getByText('In your Library', { exact: true })
                    .waitFor({ state: 'attached' });
                page.once('dialog', (dialog) => dialog.dismiss());
                await page.keyboard.press('Escape');
                assert.equal(await owned.isVisible(), true);
                page.once('dialog', (dialog) => dialog.accept());
                await page.keyboard.press('Escape');
                await owned.waitFor({ state: 'hidden' });
                await page.waitForFunction(
                    () =>
                        document.activeElement?.getAttribute('aria-label') ===
                        'Album actions',
                );
                assert.equal(
                    await page
                        .getByLabel('Album actions')
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                    await page.evaluate(
                        () =>
                            (document.activeElement as HTMLElement | null)
                                ?.outerHTML ?? 'no focused element',
                    ),
                );
                await page.goto(`${base}${path}`);
                await cards.nth(1).waitFor();
                await albumLink.focus();
                assert.equal(
                    await albumLink.evaluate(
                        (element) => getComputedStyle(element).outlineWidth,
                    ),
                    '3px',
                );
                await page.keyboard.press('Tab');
                assert.equal(
                    await cards
                        .nth(1)
                        .getByRole('link', { name: 'Radiohead', exact: true })
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                await page.keyboard.press('Enter');
                await page.waitForURL(`**/artists/${id(90)}?*`);
                await page.goto(`${base}${path}`);
                await cards.nth(1).waitFor();
                await albumLink.focus();
                await page.keyboard.press('Enter');
                await page.waitForURL(`**/albums/${id(1)}?*`);
                await visible(page, 'heading', 'Kid A');

                state = 'error';
                await page.goto(`${base}${path}`);
                await navigation
                    .getByRole('link', {
                        name: list,
                        description: 'Count unavailable',
                    })
                    .waitFor();
                await navigation
                    .getByRole('link', { name: list })
                    .getByText('—', { exact: true })
                    .waitFor();
                await page
                    .getByRole('alert')
                    .getByText('List unavailable. Please retry.')
                    .waitFor();
                // The error and retry message replaces the Skeletons.
                assert.equal(
                    await navigation
                        .getByRole('link', { name: list })
                        .locator('[data-slot="skeleton"]')
                        .count(),
                    0,
                );
                assert.equal(
                    await contentSkeletons(page.locator('main')).count(),
                    0,
                );
                assert.equal(
                    await page.locator('main [aria-busy="true"]').count(),
                    0,
                );
                state = 'empty';
                await page
                    .getByRole('button', { name: 'Retry', exact: true })
                    .click();
                await page
                    .getByRole('heading', {
                        name: `Your ${list.toLowerCase()} is empty`,
                    })
                    .waitFor();
                await page
                    .getByText(
                        list === 'Wishlist'
                            ? 'Keep track of editions you would like to own.'
                            : 'Keep track of the editions you own.',
                    )
                    .waitFor();
                await navigation
                    .getByRole('link', {
                        name: list,
                        description: '0 albums',
                    })
                    .waitFor();
                await navigation
                    .getByRole('link', { name: list })
                    .getByText('0', { exact: true })
                    .waitFor();
                await page
                    .getByRole('link', { name: 'Search Artists and Albums' })
                    .click();
                await page.waitForURL('**/search');
            }
            state = 'data';
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(base);
            const formatTabs = page.getByRole('tablist', { name: 'Format' });
            const formatTab = (name: string) =>
                formatTabs.getByRole('tab', { name, exact: true });
            const isSelected = async (name: string) =>
                (await formatTab(name).getAttribute('aria-selected')) ===
                'true';
            await formatTabs.waitFor();
            assert.deepEqual(
                await formatTabs.getByRole('tab').allInnerTexts(),
                ['All', 'Vinyl/LP', 'CD', 'Digital', 'Cassette', 'Unknown'],
            );
            assert.equal(await isSelected('All'), true);
            await formatTab('CD').click();
            await page.waitForURL(
                (url) => url.searchParams.get('format') === 'cd',
            );
            assert.equal(await isSelected('CD'), true);
            const libraryCards = page
                .getByRole('list', { name: 'Library albums' })
                .getByRole('listitem');
            await page.waitForFunction(
                () =>
                    document.querySelectorAll(
                        '[aria-label="Library albums"] li',
                    ).length === 2,
            );
            await libraryCards.nth(1).waitFor();
            assert.equal(await libraryCards.count(), 2);
            assert.equal(await libraryCards.getByText('Kid A').count(), 1);
            assert.equal(await libraryCards.getByText('Deluxe').count(), 0);
            await navigation
                .getByRole('link', {
                    name: 'Library',
                    description: '3 albums',
                })
                .waitFor();
            await formatTab('Unknown').click();
            await page.waitForURL(
                (url) => url.searchParams.get('format') === 'unknown',
            );
            await page.waitForFunction(
                () =>
                    document.querySelectorAll(
                        '[aria-label="Library albums"] li',
                    ).length === 1,
            );
            assert.equal(await libraryCards.count(), 1);
            assert.equal(await libraryCards.getByText('Kid A').count(), 1);
            assert.equal(await libraryCards.getByText('Deluxe').count(), 0);
            await page.reload();
            await formatTabs.waitFor();
            assert.equal(await isSelected('Unknown'), true);
            assert.equal(await libraryCards.count(), 1);
            await page.goBack();
            await page.waitForURL(
                (url) => url.searchParams.get('format') === 'cd',
            );
            await page.waitForFunction(
                () =>
                    document.querySelectorAll(
                        '[aria-label="Library albums"] li',
                    ).length === 2,
            );
            assert.equal(await isSelected('CD'), true);
            await page.goBack();
            await page.waitForURL((url) => !url.searchParams.has('format'));
            await page.waitForFunction(
                () =>
                    document.querySelectorAll(
                        '[aria-label="Library albums"] li',
                    ).length === 3,
            );
            assert.equal(await isSelected('All'), true);
            assert.equal(await libraryCards.count(), 3);
            await formatTab('All').focus();
            await page.keyboard.press('ArrowRight');
            await page.waitForURL(
                (url) => url.searchParams.get('format') === 'vinyl',
            );
            assert.equal(await isSelected('Vinyl/LP'), true);
            await page.keyboard.press('End');
            await page.waitForURL(
                (url) => url.searchParams.get('format') === 'unknown',
            );
            assert.equal(await isSelected('Unknown'), true);
            await page.keyboard.press('Home');
            await page.waitForURL((url) => !url.searchParams.has('format'));
            assert.equal(await isSelected('All'), true);
            await page.goto(`${base}/?format=cassette`);
            await page
                .getByRole('heading', {
                    name: 'No albums match these filters',
                })
                .waitFor();
            assert.equal(await isSelected('Cassette'), true);
            await page.getByRole('button', { name: 'Clear filters' }).click();
            await page.waitForURL(base);
            assert.equal(await libraryCards.count(), 3);
            await page.goto(`${base}/wishlist`);
            await formatTabs.waitFor();
            assert.deepEqual(
                await formatTabs.getByRole('tab').allInnerTexts(),
                ['All', 'Vinyl/LP', 'CD', 'Digital', 'Cassette'],
            );
            assert.match(
                await page
                    .getByRole('list', { name: 'Wishlist albums' })
                    .innerText(),
                /Standard · Any format.*Deluxe · Digital/su,
            );
            await formatTab('Cassette').click();
            await page.waitForURL(
                (url) =>
                    url.pathname === '/wishlist' &&
                    url.searchParams.get('format') === 'cassette',
            );
            await page.reload();
            await formatTabs.waitFor();
            assert.equal(await isSelected('Cassette'), true);
            assert.match(
                await page
                    .getByRole('list', { name: 'Wishlist albums' })
                    .innerText(),
                /Standard · Any format/su,
            );
            assert.doesNotMatch(
                await page
                    .getByRole('list', { name: 'Wishlist albums' })
                    .innerText(),
                /Deluxe · Digital/su,
            );
            await formatTab('All').focus();
            await page.keyboard.press('ArrowRight');
            await page.waitForURL(
                (url) => url.searchParams.get('format') === 'vinyl',
            );
            await formatTab('Vinyl/LP').press('Home');
            await page.waitForURL(`${base}/wishlist`);
            await page.route('**/api/albums/*/artwork?*', (route) =>
                route.fulfill({ status: 503 }),
            );
            await page.goto(`${base}/wishlist`);
            const firstArtwork = page
                .getByRole('list', { name: 'Wishlist albums' })
                .getByRole('listitem')
                .first()
                .locator('.album-art');
            await firstArtwork
                .getByRole('alert')
                .getByText('Artwork could not be loaded. Please retry.')
                .waitFor();
            assert.equal(
                await firstArtwork
                    .getByRole('img', { name: 'Album cover missing' })
                    .count(),
                0,
            );
            // While artwork is held, its frame is a busy Skeleton of the
            // final size; the picture then replaces it.
            await page.unroute('**/api/albums/*/artwork?*');
            let releaseArtwork = () => {};
            const artworkGate = new Promise<void>((resolveArtwork) => {
                releaseArtwork = resolveArtwork;
            });
            await page.route('**/api/albums/*/artwork?*', async (route) => {
                await artworkGate;
                await route.fulfill({ contentType: 'image/png', body: pixel });
            });
            await page.goto(`${base}/wishlist?sort=title`);
            await firstArtwork.waitFor();
            assert.equal(await firstArtwork.getAttribute('aria-busy'), 'true');
            const artworkSkeleton = firstArtwork.locator(
                '[data-slot="skeleton"]',
            );
            assert.equal(await artworkSkeleton.isVisible(), true);
            const [frameBox, skeletonBox] = await readBoxes(
                firstArtwork,
                artworkSkeleton,
            );
            assert.ok(frameBox && skeletonBox);
            assert.ok(Math.abs(frameBox.width - skeletonBox.width) <= 2);
            assert.ok(Math.abs(frameBox.height - skeletonBox.height) <= 2);
            assert.equal(await firstArtwork.getByText(/Loading/u).count(), 0);
            releaseArtwork();
            assert.equal(
                await imageLoads(firstArtwork.locator('img').first()),
                true,
            );
            await artworkSkeleton.waitFor({ state: 'detached' });
            assert.equal(await firstArtwork.getAttribute('aria-busy'), null);
            await page.unroute('**/api/albums/*/artwork?*');
            await page.route('**/api/albums/*/artwork?*', (route) =>
                route.fulfill({ status: 404 }),
            );
            await page.reload();
            await firstArtwork
                .getByRole('img', { name: 'Album cover missing' })
                .waitFor();
            await page
                .getByRole('list', { name: 'Wishlist albums' })
                .getByRole('link', { name: /Kid A/u })
                .waitFor();

            const fixture = album(10, 'Another album');
            let library: string[] | null = null;
            let wishlist: string[] | null = null;
            let failSave = true;
            let wishSaveMode: 'error' | 'null' | 'ok' = 'error';
            let releaseSave = () => {};
            const saveGate = new Promise<void>((resolveSave) => {
                releaseSave = resolveSave;
            });
            let albumMode: 'held' | 'error' | 'ok' = 'held';
            let releaseAlbum = () => {};
            let albumRequested = () => {};
            const albumRequest = new Promise<void>((resolveRequest) => {
                albumRequested = resolveRequest;
            });
            await page.route(`**/api/albums/${id(10)}`, async (route) => {
                if (albumMode === 'held') {
                    albumRequested();
                    await new Promise<void>((resolveAlbum) => {
                        releaseAlbum = resolveAlbum;
                    });
                }
                if (albumMode === 'error')
                    return route.fulfill({
                        status: 500,
                        json: { error: 'Album unavailable. Please retry.' },
                    });
                return route.fulfill({ json: fixture });
            });
            await page.route(`**/api/albums/${id(10)}/editions`, (route) =>
                route.fulfill({
                    json: { album: null, editions: [] },
                }),
            );
            await page.route(
                `**/api/albums/${id(10)}/selections`,
                async (route) => {
                    if (route.request().method() === 'PUT') {
                        const change = route.request().postDataJSON();
                        if (change.list === 'library') {
                            if (failSave)
                                return route.fulfill({
                                    status: 500,
                                    json: { error: 'Storage failed.' },
                                });
                            await saveGate;
                            library = change.selections[0]?.formats ?? null;
                        } else {
                            if (wishSaveMode === 'error')
                                return route.fulfill({
                                    status: 500,
                                    json: { error: 'Wishlist unavailable.' },
                                });
                            if (wishSaveMode === 'null')
                                return route.fulfill({ json: null });
                            wishlist = change.selections[0]?.formats ?? null;
                        }
                    }
                    return route.fulfill({
                        json: {
                            hasLibrary: library !== null,
                            hasWishlist: wishlist !== null,
                            // The Album's derived Standard edition.
                            editions: [
                                {
                                    id: '10000000-0000-4000-8000-000000000102',
                                    kind: 'standard',
                                    name: 'Standard edition',
                                    derivedName: 'Standard edition',
                                    formats: [],
                                    libraryFormats: library,
                                    libraryCopyCount: library?.length ?? 0,
                                    wishlistFormats: wishlist,
                                },
                            ],
                        },
                    });
                },
            );
            // While the Album is held, the page shows a Skeleton hero in a
            // busy region that announces the load to screen readers only.
            await page.goto(`${base}/albums/${id(10)}`);
            await albumRequest;
            const albumLoading = page
                .locator('main [aria-busy="true"]')
                .filter({ has: page.getByRole('status') });
            await albumLoading
                .getByRole('status')
                .getByText('Loading album...')
                .waitFor({ state: 'attached' });
            await assertVisuallyHidden(
                albumLoading.getByText('Loading album...'),
            );
            assert.ok(
                (await albumLoading
                    .locator('[data-slot="skeleton"]')
                    .filter({ visible: true })
                    .count()) >= 3,
            );
            assert.equal(
                await page.getByRole('heading', { level: 1 }).count(),
                0,
            );
            albumMode = 'error';
            releaseAlbum();
            // A failed load replaces the Skeleton hero with the error and Retry.
            await page
                .getByRole('alert')
                .getByText('Album unavailable. Please retry.')
                .waitFor();
            assert.equal(await albumLoading.count(), 0);
            assert.equal(
                await contentSkeletons(page.locator('main')).count(),
                0,
            );
            albumMode = 'ok';
            await page
                .getByRole('button', { name: 'Retry', exact: true })
                .click();
            await visible(page, 'heading', 'Another album');
            assert.equal(await page.getByText('Loading album...').count(), 0);
            assert.equal(
                await page
                    .getByRole('region', { name: 'Album details' })
                    .getAttribute('aria-busy'),
                null,
            );
            await openAlbumActions(page);
            const libraryTrigger = page.getByRole('menuitem', {
                name: 'Manage Library',
            });
            assert.equal(
                await libraryTrigger.getAttribute('aria-haspopup'),
                'dialog',
            );
            assert.equal(
                await libraryTrigger.getAttribute('aria-expanded'),
                'false',
            );
            await libraryTrigger.focus();
            await page.keyboard.press('Enter');
            await page
                .getByRole('dialog', { name: 'Library Editions' })
                .waitFor();
            const libraryDialog = page.getByRole('dialog');
            for (const width of [320, 768, 1280]) {
                await page.setViewportSize({ width, height: 900 });
                assert.equal(await fitsWindow(page), true);
                const bounds = await libraryDialog.boundingBox();
                assert.ok(
                    bounds && bounds.x >= 0 && bounds.x + bounds.width <= width,
                );
            }
            await page.setViewportSize({ width: 320, height: 844 });
            await page.evaluate(() => {
                document.body.style.zoom = '2';
            });
            assert.equal(await fitsWindow(page), true);
            const zoomedBounds = await libraryDialog.boundingBox();
            assert.ok(
                zoomedBounds &&
                    zoomedBounds.x >= 0 &&
                    zoomedBounds.x + zoomedBounds.width <= 320,
                JSON.stringify(zoomedBounds),
            );
            await libraryDialog
                .getByRole('button', { name: 'Close' })
                .scrollIntoViewIfNeeded();
            await page.evaluate(() => {
                document.body.style.zoom = '';
            });
            await page.setViewportSize({ width: 1280, height: 900 });
            await libraryDialog
                .getByLabel('Standard edition', { exact: true })
                .check();
            await libraryDialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await libraryDialog
                .getByRole('alert')
                .getByText('Choose at least one owned format for each Edition.')
                .waitFor();
            assert.equal(
                await libraryDialog
                    .getByRole('group', { name: 'Standard edition' })
                    .getAttribute('aria-describedby'),
                'edition-selection-error',
            );
            await libraryDialog.getByLabel('CD', { exact: true }).check();
            page.once('dialog', (dialog) => dialog.dismiss());
            await page.mouse.click(5, 5);
            assert.equal(await libraryDialog.isVisible(), true);
            assert.equal(
                await libraryDialog
                    .getByLabel('CD', { exact: true })
                    .isChecked(),
                true,
            );
            await libraryDialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await libraryDialog
                .getByRole('alert')
                .getByText('Storage failed.')
                .waitFor();
            failSave = false;
            const saveButton = libraryDialog.getByRole('button', {
                name: 'Save selections',
            });
            const idleWidth = (await saveButton.boundingBox())?.width;
            await saveButton.click();
            await libraryDialog
                .getByRole('status')
                .getByText('Saving selections...')
                .waitFor();
            // While the save is held, the button shows a Spinner before its
            // unchanged label, is disabled and keeps its width.
            const saveSpinner = saveButton.locator('[data-slot="spinner"]');
            await saveSpinner.waitFor();
            assert.equal(
                (await saveButton.innerText()).trim(),
                'Save selections',
            );
            assert.equal(await saveButton.isDisabled(), true);
            assert.equal(
                (await saveButton.boundingBox())?.width,
                idleWidth,
                'the pending Save button should keep its width',
            );
            assert.equal(
                await libraryDialog
                    .getByRole('button', { name: 'Close' })
                    .isDisabled(),
                true,
            );
            // Spinners and Skeletons animate, except under reduced motion.
            await page.evaluate(
                (html) => document.body.insertAdjacentHTML('beforeend', html),
                renderToStaticMarkup(
                    createElement(Skeleton, { className: 'h-4 w-24' }),
                ),
            );
            const skeleton = page.locator('[data-slot="skeleton"]').last();
            const animations = (locator: Locator) =>
                locator.evaluate((element) =>
                    [element, ...element.querySelectorAll('*')].map(
                        (node) => getComputedStyle(node).animationName,
                    ),
                );
            assert.ok(
                (await animations(saveSpinner)).some((name) => name !== 'none'),
                'the Spinner should animate',
            );
            assert.ok(
                (await animations(skeleton)).some((name) => name !== 'none'),
                'the Skeleton should animate',
            );
            await page.emulateMedia({ reducedMotion: 'reduce' });
            assert.deepEqual(
                [
                    ...new Set([
                        ...(await animations(saveSpinner)),
                        ...(await animations(skeleton)),
                    ]),
                ],
                ['none'],
                'Spinners and Skeletons should not animate under reduced motion',
            );
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await skeleton.evaluate((element) => element.remove());
            await page.keyboard.press('Escape');
            assert.equal(await libraryDialog.isVisible(), true);
            releaseSave();
            await libraryDialog.waitFor({ state: 'hidden' });
            await page.getByText('Library selections saved.').waitFor();
            await page.getByText('In your Library', { exact: true }).waitFor();
            await page.waitForFunction(
                () =>
                    document.activeElement?.getAttribute('aria-label') ===
                    'Album actions',
            );

            await openStandard(page, 'Wishlist');
            await page
                .getByRole('dialog', { name: 'Wishlist Editions' })
                .waitFor();
            const wishlistDialog = page.getByRole('dialog');
            await wishlistDialog
                .getByLabel('Standard edition', { exact: true })
                .check();
            await wishlistDialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await wishlistDialog
                .getByRole('alert')
                .getByText('Wishlist unavailable.')
                .waitFor();
            assert.equal(
                await wishlistDialog
                    .getByRole('group', { name: 'Standard edition' })
                    .getAttribute('aria-describedby'),
                'edition-selection-error',
            );
            wishSaveMode = 'null';
            await wishlistDialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await wishlistDialog
                .getByRole('alert')
                .getByText(
                    'Editions returned an invalid response. Please retry.',
                )
                .waitFor();
            wishSaveMode = 'ok';
            await wishlistDialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await wishlistDialog.waitFor({ state: 'hidden' });
            await page.getByText('Wishlist selections saved.').waitFor();
            await page.getByText('In your Wishlist', { exact: true }).waitFor();
            await page.getByText('In your Library', { exact: true }).waitFor();
            await openStandard(page, 'Wishlist');
            const editingWish = page.getByRole('dialog', {
                name: 'Wishlist Editions',
            });
            await editingWish.getByLabel('Digital').check();
            page.once('dialog', (dialog) => dialog.accept());
            await editingWish.getByRole('button', { name: 'Close' }).click();
            await editingWish.waitFor({ state: 'hidden' });
            await openStandard(page, 'Wishlist');
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('Digital')
                    .isChecked(),
                false,
            );
        } finally {
            await browser?.close();
            if (child) await stopApp(child, () => logs);
            await rm(directory, { recursive: true, force: true });
        }
    },
);

function wishlistFormat(list: 'Library' | 'Wishlist') {
    return list === 'Wishlist'
        ? /Kid A.*Radiohead.*2000.*Standard · Any format.*Deluxe · Digital/su
        : /Kid A.*Radiohead.*2000.*Standard · Vinyl\/LP, CD, Unknown format.*Deluxe · Digital/su;
}

test(
    'album search works in the application with isolated catalog services',
    { timeout: 360_000 },
    async (t) => {
        const directory = await mkdtemp(join(tmpdir(), 'discfolio-browser-'));
        const config = join(directory, 'config');
        let browser: Browser | undefined;
        let child: ChildProcess | undefined;
        let logs = '';
        let failures = 0;
        // Only requests to a path with this ending take a failure.
        let failingPath = '';
        let failureStatus = 500;
        let artworkOffline = false;
        let releaseArtworkAvailable = false;
        let refreshedAlbum = false;
        let refreshedRelease = false;
        let updatedArtwork = false;
        let failReleasePages = false;
        let failLaterReleasePage = false;
        let twoReleasePages = false;
        let creditMode: 'normal' | 'partial' | 'missing-id' = 'normal';
        let mediaMode:
            | 'normal'
            | 'missing'
            | 'blank'
            | 'unreadable'
            | 'unsupported' = 'normal';
        const artworkRequests: string[] = [];
        let releaseRequests = 0;
        let generation = 0;
        const requests: {
            at: number;
            path: string;
            query: string;
            offset: string;
            agent: string | undefined;
            generation: number;
        }[] = [];
        const catalog = createServer((request, response) => {
            const url = new URL(request.url ?? '/', 'http://localhost');
            if (url.pathname.startsWith('/artwork/')) {
                artworkRequests.push(url.pathname);
                if (artworkOffline) {
                    response.writeHead(503).end();
                } else if (
                    (url.pathname.includes('/release/') &&
                        !releaseArtworkAvailable) ||
                    (url.pathname.includes('/release-group/') &&
                        url.pathname.includes(id(2)))
                ) {
                    response.writeHead(404).end();
                } else {
                    response
                        .writeHead(200, { 'Content-Type': 'image/png' })
                        .end(
                            url.pathname.includes('/release/')
                                ? editionPixel
                                : updatedArtwork &&
                                    url.pathname.includes(id(11))
                                  ? editionPixel
                                  : pixel,
                        );
                }
                return;
            }
            response.setHeader('Content-Type', 'application/json');
            if (!url.pathname.endsWith('/release')) {
                requests.push({
                    at: performance.now(),
                    path: url.pathname,
                    query: url.searchParams.get('query') ?? '',
                    offset: url.searchParams.get('offset') ?? '',
                    agent: request.headers['user-agent'],
                    generation,
                });
            }
            if (failures > 0 && url.pathname.endsWith(failingPath)) {
                failures -= 1;
                response.writeHead(failureStatus).end('{}');
                return;
            }
            if (url.pathname.endsWith('/release')) {
                // The eligibility check browses Releases without includes;
                // Release discovery asks for their recordings.
                if (
                    url.searchParams.has('release-group') &&
                    !url.searchParams.get('inc')?.includes('recordings')
                ) {
                    response.end(
                        JSON.stringify({
                            'release-count': 1,
                            releases: [{ status: 'Official' }],
                        }),
                    );
                    return;
                }
                if (url.pathname.endsWith('/artist')) {
                    response.end(JSON.stringify({ count: 0, artists: [] }));
                    return;
                }
                releaseRequests += 1;
                if (
                    failReleasePages ||
                    (failLaterReleasePage &&
                        Number(url.searchParams.get('offset')) > 0)
                ) {
                    response.writeHead(500).end('{}');
                    return;
                }
                const albumId = url.searchParams.get('release-group') ?? '';
                const secondPage =
                    twoReleasePages &&
                    Number(url.searchParams.get('offset')) > 0;
                const releaseId = `00000000-${secondPage ? '0001' : '0000'}-4000-8000-${albumId.slice(-12)}`;
                // Every Release has the same tracklist, so the Album has a
                // Standard edition; Unofficial album also has a live Release
                // with another tracklist, which goes to its Unknown edition.
                const track = (recording: string) => ({
                    position: 1,
                    recording: {
                        id: `${recording}-0000-4000-8000-${albumId.slice(-12)}`,
                    },
                });
                const liveRelease = albumId === id(9) && !secondPage;
                response.end(
                    JSON.stringify({
                        'release-count':
                            (failLaterReleasePage || twoReleasePages ? 2 : 1) +
                            (liveRelease ? 1 : 0),
                        releases: [
                            ...(liveRelease
                                ? [
                                      {
                                          id: `00000000-0002-4000-8000-${albumId.slice(-12)}`,
                                          title: 'Unofficial album (Live)',
                                          status: 'Official',
                                          date: '2001-06-04',
                                          country: 'GB',
                                          'label-info': [],
                                          'artist-credit': [],
                                          'release-group': {},
                                          media: [
                                              {
                                                  format: 'CD',
                                                  tracks: [track('bbbbbbbb')],
                                              },
                                          ],
                                      },
                                  ]
                                : []),
                            {
                                id: releaseId,
                                title: secondPage
                                    ? 'Bonus release'
                                    : refreshedRelease
                                      ? 'Updated release'
                                      : 'Kid A',
                                status: 'Official',
                                date: '2000-10-02',
                                country: 'GB',
                                'label-info': [],
                                'artist-credit': [],
                                'release-group': {},
                                ...(mediaMode === 'missing' && !secondPage
                                    ? { media: [] }
                                    : {
                                          media: [
                                              {
                                                  tracks: [track('aaaaaaaa')],
                                                  format:
                                                      mediaMode === 'blank'
                                                          ? ' '
                                                          : mediaMode ===
                                                              'unreadable'
                                                            ? 42
                                                            : mediaMode ===
                                                                'unsupported'
                                                              ? 'SACD'
                                                              : refreshedRelease
                                                                ? 'Cassette'
                                                                : 'CD',
                                              },
                                          ],
                                      }),
                            },
                        ],
                    }),
                );
                return;
            }
            const albumId = url.pathname.match(
                /\/release-group\/([^/]+)$/u,
            )?.[1];
            if (albumId) {
                const album =
                    groups.find((item) => item.id === albumId) ??
                    (albumId === id(11)
                        ? group(11, 'Refresh album', {
                              'artist-credit': [
                                  {
                                      artist: { id: id(90), name: 'Radiohead' },
                                      joinphrase: ' & ',
                                  },
                                  {
                                      artist: {
                                          id: id(91),
                                          name: 'Collaborator',
                                      },
                                  },
                              ],
                          })
                        : null);
                if (album)
                    response.end(
                        JSON.stringify(
                            albumId === id(11)
                                ? {
                                      ...album,
                                      ...(refreshedAlbum
                                          ? { title: 'Updated album' }
                                          : {}),
                                      ...(creditMode === 'partial'
                                          ? {
                                                'artist-credit': [
                                                    {
                                                        artist: {
                                                            id: id(90),
                                                            name: 'Radiohead',
                                                        },
                                                    },
                                                    {},
                                                ],
                                            }
                                          : creditMode === 'missing-id'
                                            ? {
                                                  'artist-credit': [
                                                      {
                                                          artist: {
                                                              name: 'Radiohead',
                                                          },
                                                      },
                                                  ],
                                              }
                                            : {}),
                                  }
                                : album,
                        ),
                    );
                else response.writeHead(404).end('{}');
                return;
            }
            const offset = Number(url.searchParams.get('offset') ?? '0');
            response.end(
                JSON.stringify({
                    count: groups.length,
                    'release-groups':
                        offset === 0
                            ? groups.slice(0, 9)
                            : groups.slice(offset),
                }),
            );
        });
        const catalogPort = await listen(catalog);

        try {
            const port = await freePort();
            const base = `http://127.0.0.1:${port}`;
            const orm = await MikroORM.init({
                ...createDatabaseConfig(config),
                migrations: {
                    snapshot: false,
                    migrationsList: [
                        {
                            name: '001-create-schema',
                            class: Migration001CreateSchema,
                        },
                    ],
                },
            });
            try {
                await orm.migrator.up();
            } finally {
                await orm.close();
            }
            const startApp = () => {
                generation += 1;
                return spawn(
                    process.execPath,
                    [join(root, 'scripts', 'browser-test-server.mjs')],
                    {
                        windowsHide: true,
                        cwd: root,
                        env: {
                            ...process.env,
                            PORT: String(port),
                            DISCFOLIO_CONFIG_DIR: config,
                            DISCFOLIO_MUSICBRAINZ_URL: `http://127.0.0.1:${catalogPort}/ws/2/`,
                            DISCFOLIO_ARTWORK_URL: `http://127.0.0.1:${catalogPort}/artwork/`,
                            NEXT_TELEMETRY_DISABLED: '1',
                        },
                        stdio: ['ignore', 'pipe', 'pipe'],
                    },
                );
            };
            const attachLogs = (process: ChildProcess) => {
                process.stdout?.on('data', (chunk: Buffer) => {
                    logs += chunk.toString();
                });
                process.stderr?.on('data', (chunk: Buffer) => {
                    logs += chunk.toString();
                });
            };
            child = startApp();
            attachLogs(child);
            await waitForServer(base, child, { logs: () => logs });
            const health = await fetch(`${base}/api/health`);
            assert.equal(health.status, 200);
            assert.ok(
                (await readdir(config)).some(
                    (name) => name === 'discfolio.sqlite',
                ),
            );

            browser = await chromium.launch();
            const context = await browser.newContext({
                viewport: { width: 390, height: 844 },
            });
            await context.route('**/*', async (route) => {
                const url = new URL(route.request().url());
                if (url.hostname === 'coverartarchive.org') {
                    throw new Error('Artwork requests must use Discfolio.');
                } else if (url.origin === base) {
                    await route.continue();
                } else {
                    await route.abort();
                }
            });
            const page = await context.newPage();

            await t.test(
                'responsive navigation starts at Library',
                async () => {
                    await page.goto(base);
                    await visible(page, 'heading', 'Library');
                    await page
                        .getByRole('link', {
                            name: 'Library',
                            description: '0 albums',
                        })
                        .waitFor();
                    await page
                        .getByRole('link', {
                            name: 'Wishlist',
                            description: '0 albums',
                        })
                        .waitFor();
                    await page.keyboard.press('Tab');
                    assert.equal(
                        await page.evaluate(() =>
                            document.activeElement?.textContent?.trim(),
                        ),
                        'Skip to content',
                    );
                    assert.equal(
                        await page.evaluate(
                            () =>
                                getComputedStyle(document.activeElement!)
                                    .outlineWidth,
                        ),
                        '3px',
                    );
                    await (await visible(page, 'link', 'Wishlist')).click();
                    await visible(page, 'heading', 'Wishlist');
                    await (await visible(page, 'link', 'Search')).click();
                    await visible(page, 'heading', 'Search music');
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    const zoomLayout = await page.evaluate(() => ({
                        scrollWidth: document.documentElement.scrollWidth,
                        innerWidth: window.innerWidth,
                        clientWidth: document.documentElement.clientWidth,
                        overflowing: Array.from(document.querySelectorAll('*'))
                            .filter(
                                (element) =>
                                    element.getBoundingClientRect().right >
                                    document.documentElement.clientWidth + 1,
                            )
                            .map((element) => ({
                                tag: element.tagName,
                                text: element.textContent?.trim().slice(0, 60),
                                right: element.getBoundingClientRect().right,
                            }))
                            .slice(0, 12),
                    }));
                    assert.equal(
                        zoomLayout.scrollWidth <= zoomLayout.innerWidth,
                        true,
                        JSON.stringify(zoomLayout),
                    );
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    await page.setViewportSize({ width: 768, height: 1024 });
                    assert.equal(await fitsWindow(page), true);
                    await page.setViewportSize({ width: 1280, height: 900 });
                },
            );

            await t.test(
                'unified search keeps Artist and Album results independent',
                async (searchTest) => {
                    await page.goto(`${base}/search`);
                    let failArtist = true;
                    let failAlbum = true;
                    let finishRefresh = () => {};
                    const refreshGate = new Promise<void>((resolveRefresh) => {
                        finishRefresh = resolveRefresh;
                    });
                    const received: {
                        type: 'artist' | 'album';
                        query: string;
                        offset: string;
                    }[] = [];
                    await page.route(
                        '**/api/artists/search?*',
                        async (route) => {
                            const parameters = new URL(route.request().url())
                                .searchParams;
                            const query = parameters.get('q') ?? '';
                            const offset = parameters.get('offset') ?? '0';
                            received.push({
                                type: 'artist',
                                query,
                                offset,
                            });
                            if (query === 'cached') {
                                const refresh =
                                    parameters.get('refresh') === '1';
                                if (refresh) await refreshGate;
                                await route.fulfill({
                                    json: {
                                        artists: [
                                            {
                                                id: id(86),
                                                name: refresh
                                                    ? 'Refreshed artist'
                                                    : 'Cached artist',
                                                disambiguation: null,
                                                type: 'Group',
                                                country: 'GB',
                                            },
                                        ],
                                        nextOffset: null,
                                        cacheState: refresh ? 'live' : 'stale',
                                        cachedAt: new Date().toISOString(),
                                    },
                                });
                                return;
                            }
                            if (
                                query === 'partial' &&
                                offset === '0' &&
                                failArtist
                            ) {
                                await route.fulfill({
                                    status: 503,
                                    json: {
                                        error: 'Artist search unavailable.',
                                    },
                                });
                            } else {
                                await route.fulfill({
                                    json: {
                                        artists:
                                            query === 'partial'
                                                ? [
                                                      {
                                                          id:
                                                              offset === '0'
                                                                  ? id(80)
                                                                  : id(83),
                                                          name:
                                                              offset === '0'
                                                                  ? 'Radiohead'
                                                                  : 'Thom Yorke',
                                                          disambiguation:
                                                              'English rock artist',
                                                          type: 'Group',
                                                          country: 'GB',
                                                      },
                                                  ]
                                                : query === 'albumfail'
                                                  ? [
                                                        {
                                                            id: id(84),
                                                            name: 'Recovered artist',
                                                            disambiguation:
                                                                null,
                                                            type: 'Person',
                                                            country: null,
                                                        },
                                                    ]
                                                  : [],
                                        nextOffset:
                                            query === 'partial' &&
                                            offset === '0'
                                                ? 25
                                                : null,
                                    },
                                });
                            }
                        },
                    );
                    await page.route(
                        '**/api/albums/search?*',
                        async (route) => {
                            const parameters = new URL(route.request().url())
                                .searchParams;
                            const query = parameters.get('q') ?? '';
                            const offset = parameters.get('offset') ?? '0';
                            received.push({
                                type: 'album',
                                query,
                                offset,
                            });
                            if (query === 'cached') {
                                const refresh =
                                    parameters.get('refresh') === '1';
                                if (refresh) await refreshGate;
                                await route.fulfill({
                                    json: {
                                        albums: [
                                            {
                                                id: id(87),
                                                title: refresh
                                                    ? 'Refreshed album'
                                                    : 'Cached album',
                                                artist: 'Cached artist',
                                                year: '2020',
                                            },
                                        ],
                                        nextOffset: null,
                                        cacheState: refresh ? 'live' : 'stale',
                                        cachedAt: new Date().toISOString(),
                                    },
                                });
                                return;
                            }
                            if (query === 'albumfail' && failAlbum) {
                                failAlbum = false;
                                await route.fulfill({
                                    status: 503,
                                    json: {
                                        error: 'Album search unavailable.',
                                    },
                                });
                                return;
                            }
                            await route.fulfill({
                                json: {
                                    albums:
                                        query === 'partial'
                                            ? [
                                                  {
                                                      id:
                                                          offset === '0'
                                                              ? id(81)
                                                              : id(82),
                                                      title:
                                                          offset === '0'
                                                              ? 'Kid A'
                                                              : 'Amnesiac',
                                                      artist: 'Radiohead',
                                                      year: '2000',
                                                  },
                                              ]
                                            : query === 'albumfail'
                                              ? [
                                                    {
                                                        id: id(85),
                                                        title: 'Recovered album',
                                                        artist: 'Recovered artist',
                                                        year: null,
                                                    },
                                                ]
                                              : [],
                                    nextOffset:
                                        query === 'partial' && offset === '0'
                                            ? 25
                                            : null,
                                },
                            });
                        },
                    );
                    searchTest.after(async () => {
                        finishRefresh();
                        await page.unroute('**/api/artists/search?*');
                        await page.unroute('**/api/albums/search?*');
                    });

                    const input = page.getByLabel('Artist or album');
                    assert.equal(
                        await page
                            .getByRole('button', {
                                name: 'Search',
                                exact: true,
                            })
                            .isDisabled(),
                        true,
                    );
                    await input.fill('partial');
                    const artistResponse = page.waitForResponse((response) =>
                        response.url().includes('/api/artists/search?'),
                    );
                    const albumResponse = page.waitForResponse((response) =>
                        response.url().includes('/api/albums/search?'),
                    );
                    await input.press('Enter');
                    await Promise.all([artistResponse, albumResponse]);
                    await page
                        .getByText('Artist search unavailable.')
                        .waitFor();
                    await page.getByText('Kid A', { exact: true }).waitFor();
                    assert.deepEqual(
                        new Set(
                            received
                                .filter(
                                    ({ query, offset }) =>
                                        query === 'partial' && offset === '0',
                                )
                                .map(({ type }) => type),
                        ),
                        new Set(['album', 'artist']),
                    );
                    assert.deepEqual(
                        await page
                            .locator('.search-result-section h2')
                            .allTextContents(),
                        ['Artists', 'Albums'],
                    );

                    failArtist = false;
                    await page
                        .getByRole('button', { name: 'Retry artist search' })
                        .click();
                    await page
                        .getByText('Radiohead', { exact: true })
                        .waitFor();
                    assert.equal(
                        await page.getByText('Kid A', { exact: true }).count(),
                        1,
                    );
                    await page
                        .getByRole('button', { name: 'Load more albums' })
                        .click();
                    await page.getByText('Amnesiac', { exact: true }).waitFor();
                    assert.equal(
                        received.some(
                            ({ type, query, offset }) =>
                                type === 'album' &&
                                query === 'partial' &&
                                offset === '25',
                        ),
                        true,
                    );
                    await page
                        .getByRole('button', { name: 'Load more artists' })
                        .click();
                    await page
                        .getByText('Thom Yorke', { exact: true })
                        .waitFor();
                    assert.equal(
                        received.some(
                            ({ type, query, offset }) =>
                                type === 'artist' &&
                                query === 'partial' &&
                                offset === '25',
                        ),
                        true,
                    );

                    await input.fill('albumfail');
                    await input.press('Enter');
                    await page.getByText('Album search unavailable.').waitFor();
                    await page
                        .getByText('Recovered artist', { exact: true })
                        .waitFor();
                    await page
                        .getByRole('button', { name: 'Retry album search' })
                        .click();
                    await page
                        .getByText('Recovered album', { exact: true })
                        .waitFor();

                    const delay = await requestDelay(
                        page,
                        'input',
                        '/search?q=debounced',
                        () => input.fill('debounced'),
                    );
                    assert.ok(delay >= 950, `searched after ${delay} ms`);
                    await page.getByText('No artists found').waitFor();
                    assert.deepEqual(
                        received
                            .filter(({ query }) => query === 'debounced')
                            .map(({ type }) => type)
                            .sort(),
                        ['album', 'artist'],
                    );

                    await input.fill('cached');
                    await page
                        .getByText('Cached artist', { exact: true })
                        .waitFor();
                    await page
                        .getByText('Cached album', { exact: true })
                        .waitFor();
                    assert.equal(
                        received.some(
                            ({ type, query, offset }) =>
                                type === 'artist' &&
                                query === 'cached' &&
                                offset === '0',
                        ),
                        true,
                    );
                    finishRefresh();
                    await page
                        .getByText('Refreshed artist', { exact: true })
                        .waitFor();
                    await page
                        .getByText('Refreshed album', { exact: true })
                        .waitFor();
                },
            );

            await t.test(
                'search results show skeleton rows while searching, loading more and refreshing',
                async () => {
                    await page.goto(`${base}/search`);
                    const searches = heldRequests();
                    let artistRefreshed = false;
                    await page.route(
                        '**/api/artists/search?*',
                        async (route) => {
                            const parameters = new URL(route.request().url())
                                .searchParams;
                            if (parameters.get('q') !== 'skeleton')
                                return route.continue();
                            await searches.hold();
                            const offset = parameters.get('offset');
                            if (parameters.get('refresh') === '1')
                                artistRefreshed = true;
                            const artist = (number: number) => ({
                                id: id(70 + number),
                                name: `Skeleton artist ${number}`,
                                disambiguation: null,
                                type: 'Group',
                                country: null,
                            });
                            await route.fulfill({
                                json:
                                    offset === '0'
                                        ? {
                                              artists: [artist(1)],
                                              nextOffset: 1,
                                          }
                                        : {
                                              artists: [artist(2)],
                                              nextOffset: null,
                                          },
                            });
                        },
                    );
                    let releaseAlbums = () => {};
                    const albumGate = new Promise<void>((resolve) => {
                        releaseAlbums = resolve;
                    });
                    await page.route(
                        '**/api/albums/search?*',
                        async (route) => {
                            if (
                                new URL(route.request().url()).searchParams.get(
                                    'q',
                                ) !== 'skeleton'
                            )
                                return route.continue();
                            await albumGate;
                            await route.fulfill({
                                status: 503,
                                json: { error: 'Album search unavailable.' },
                            });
                        },
                    );
                    const artists = page.getByRole('region', {
                        name: 'Artists',
                    });
                    const albums = page.getByRole('region', { name: 'Albums' });
                    const skeletons = (region: typeof artists) =>
                        region.locator('[data-slot="skeleton"]');
                    const visuallyHidden = (text: string) =>
                        page
                            .getByText(text, { exact: true })
                            .evaluate((element) => {
                                const box = element.getBoundingClientRect();
                                return box.width <= 1 && box.height <= 1;
                            });

                    const input = page.getByLabel('Artist or album');
                    await input.fill('skeleton');
                    await input.press('Enter');
                    await searches.held();
                    assert.equal(
                        await artists.getAttribute('aria-busy'),
                        'true',
                    );
                    assert.ok((await skeletons(artists).count()) > 0);
                    assert.ok((await skeletons(albums).count()) > 0);
                    assert.equal(
                        await visuallyHidden(
                            'Searching MusicBrainz for artists...',
                        ),
                        true,
                    );

                    searches.releaseNext();
                    await artists
                        .getByText('Skeleton artist 1', { exact: true })
                        .waitFor();
                    assert.notEqual(
                        await artists.getAttribute('aria-busy'),
                        'true',
                    );
                    assert.equal(await skeletons(artists).count(), 0);
                    assert.equal(await visuallyHidden('1 artist found'), false);

                    releaseAlbums();
                    await albums
                        .getByText('Album search unavailable.')
                        .waitFor();
                    assert.equal(await skeletons(albums).count(), 0);
                    assert.notEqual(
                        await albums.getAttribute('aria-busy'),
                        'true',
                    );
                    await albums
                        .getByRole('button', { name: 'Retry album search' })
                        .waitFor();

                    await artists
                        .getByRole('button', { name: 'Load more artists' })
                        .click();
                    await searches.held();
                    assert.equal(
                        await artists.getAttribute('aria-busy'),
                        'true',
                    );
                    await artists
                        .getByText('Skeleton artist 1', { exact: true })
                        .waitFor();
                    assert.ok((await skeletons(artists).count()) > 0);
                    searches.releaseNext();
                    await artists
                        .getByText('Skeleton artist 2', { exact: true })
                        .waitFor();
                    assert.equal(await skeletons(artists).count(), 0);

                    await input.press('Enter');
                    await searches.held();
                    assert.ok((await skeletons(artists).count()) > 0);
                    await artists
                        .getByText('Skeleton artist 2', { exact: true })
                        .waitFor();
                    await artists
                        .getByText('2 artists found · Refreshing', {
                            exact: true,
                        })
                        .waitFor();
                    searches.releaseNext();
                    await artists
                        .getByText('1 artist found', { exact: true })
                        .waitFor();
                    assert.equal(artistRefreshed, true);
                    assert.equal(await skeletons(artists).count(), 0);
                    await page.unroute('**/api/artists/search?*');
                    await page.unroute('**/api/albums/search?*');
                },
            );

            await t.test(
                'search says when its results were saved and has no cache controls',
                async (savedTest) => {
                    await page.goto(`${base}/search`);
                    const refreshes = heldRequests();
                    const day = 24 * 60 * 60 * 1000;
                    const ago = (time: number) =>
                        new Date(Date.now() - time).toISOString();
                    const artist = (name: string, number: number) => ({
                        id: id(number),
                        name,
                        disambiguation: null,
                        type: 'Group',
                        country: null,
                    });
                    let offline = true;
                    const requests: string[] = [];
                    await page.route(
                        '**/api/artists/search?*',
                        async (route) => {
                            const parameters = new URL(route.request().url())
                                .searchParams;
                            const offset = parameters.get('offset');
                            const refresh = parameters.get('refresh') === '1';
                            requests.push(
                                `${offset}${refresh ? ' refresh' : ''}`,
                            );
                            if (refresh) {
                                await refreshes.hold();
                                await route.fulfill(
                                    offline
                                        ? {
                                              status: 503,
                                              json: { error: 'Offline.' },
                                          }
                                        : {
                                              json: {
                                                  artists: [
                                                      artist(
                                                          'Fresh artist',
                                                          62,
                                                      ),
                                                  ],
                                                  nextOffset: null,
                                                  cacheState: 'live',
                                                  cachedAt: ago(0),
                                              },
                                          },
                                );
                                return;
                            }
                            await route.fulfill({
                                json:
                                    offset === '0'
                                        ? {
                                              artists: [
                                                  artist('Saved artist', 60),
                                              ],
                                              nextOffset: 25,
                                              cacheState: 'stale',
                                              cachedAt: ago(2 * day),
                                          }
                                        : {
                                              artists: [
                                                  artist('Later artist', 61),
                                              ],
                                              nextOffset: null,
                                              cacheState: 'fresh',
                                              cachedAt: ago(10 * 60 * 1000),
                                          },
                            });
                        },
                    );
                    // Saved albums without a match, so the line has no cards.
                    await page.route('**/api/albums/search?*', (route) =>
                        route.fulfill({
                            json: {
                                albums: [],
                                nextOffset: null,
                                cacheState: 'fresh',
                                cachedAt: ago(10 * 60 * 1000 + 5000),
                            },
                        }),
                    );
                    savedTest.after(async () => {
                        refreshes.releaseAll();
                        await page.unroute('**/api/artists/search?*');
                        await page.unroute('**/api/albums/search?*');
                    });
                    const artists = page.getByRole('region', {
                        name: 'Artists',
                    });
                    const line = (text: string) =>
                        artists.getByText(text, { exact: true }).waitFor();
                    const input = page.getByLabel('Artist or album');
                    const searchButton = page.getByRole('button', {
                        name: 'Search',
                        exact: true,
                    });

                    // Typing may show saved results; stale ones refresh.
                    await input.fill('saved');
                    await line(
                        '1 artist found · Saved results from 2 days ago · Refreshing',
                    );
                    await page
                        .getByText(
                            'No albums found · Saved results from 10 minutes ago',
                            { exact: true },
                        )
                        .waitFor();
                    assert.deepEqual(requests, ['0', '0 refresh']);
                    assert.equal(
                        await artists
                            .locator('[data-slot="browse-card-skeletons"]')
                            .count(),
                        1,
                    );
                    assert.equal(await searchButton.isEnabled(), true);
                    assert.equal(
                        await page
                            .getByRole('button', { name: /cache|refresh/i })
                            .count(),
                        0,
                    );

                    // A failed refresh keeps the saved results.
                    await refreshes.held();
                    refreshes.releaseNext();
                    await line(
                        '1 artist found · Saved results from 2 days ago · Could not refresh Retry',
                    );
                    await artists
                        .getByRole('alert')
                        .getByText('Could not refresh')
                        .waitFor();
                    await artists
                        .getByText('Saved artist', { exact: true })
                        .waitFor();
                    await artists
                        .getByRole('button', { name: 'Load more artists' })
                        .click();
                    // Pages saved at different times show the oldest time.
                    await line(
                        '2 artists found · Saved results from 2 days ago',
                    );

                    // Submitting the unchanged query asks for fresh results.
                    await input.press('Enter');
                    await refreshes.held();
                    await line(
                        '2 artists found · Saved results from 2 days ago · Refreshing',
                    );
                    assert.equal(await searchButton.isDisabled(), true);
                    refreshes.releaseNext();
                    const retry = artists.getByRole('button', {
                        name: 'Retry refreshing artists',
                    });
                    await retry.waitFor();
                    offline = false;
                    await retry.click();
                    await refreshes.held();
                    refreshes.releaseNext();
                    await line('1 artist found');
                    await artists
                        .getByText('Fresh artist', { exact: true })
                        .waitFor();
                    assert.deepEqual(requests, [
                        '0',
                        '0 refresh',
                        '25',
                        '0 refresh',
                        '0 refresh',
                    ]);
                },
            );

            // Answers both searches; the test sets the answer and may hold it.
            const savedArtist = {
                id: id(63),
                name: 'Line artist',
                disambiguation: null,
                type: 'Group',
                country: null,
            };
            const routeSearches = async (
                answer: (request: {
                    kind: 'artist' | 'album';
                    offset: string | null;
                    refresh: boolean;
                }) => Promise<Parameters<Route['fulfill']>[0]>,
            ) => {
                await page.route(
                    /\/api\/(artists|albums)\/search\?/u,
                    async (route) => {
                        const url = new URL(route.request().url());
                        const response = await answer({
                            kind: url.pathname.includes('artists')
                                ? 'artist'
                                : 'album',
                            offset: url.searchParams.get('offset'),
                            refresh: url.searchParams.get('refresh') === '1',
                        });
                        // An aborted search no longer takes an answer.
                        await route.fulfill(response).catch(() => {});
                    },
                );
                return () => page.unroute(/\/api\/(artists|albums)\/search\?/u);
            };
            const noAlbums = { json: { albums: [], nextOffset: null } };
            const artistsRegion = page.getByRole('region', { name: 'Artists' });

            await t.test(
                'Enter asks for fresh results while a typed search runs',
                async (enterTest) => {
                    await page.goto(`${base}/search`);
                    const typed = heldRequests();
                    const refreshed: string[] = [];
                    const unroute = await routeSearches(
                        async ({ kind, refresh }) => {
                            if (refresh) refreshed.push(kind);
                            if (kind === 'album') return noAlbums;
                            if (!refresh) await typed.hold();
                            return {
                                json: {
                                    artists: [
                                        {
                                            ...savedArtist,
                                            name: refresh
                                                ? 'Fresh artist'
                                                : 'Typed artist',
                                        },
                                    ],
                                    nextOffset: null,
                                },
                            };
                        },
                    );
                    enterTest.after(async () => {
                        typed.releaseAll();
                        await unroute();
                    });
                    const input = page.getByLabel('Artist or album');
                    await input.fill('interrupted');
                    await typed.held();
                    await page.getByText('No albums found').waitFor();
                    await input.press('Enter');
                    await artistsRegion
                        .getByText('Fresh artist', { exact: true })
                        .waitFor({ timeout: 5000 });
                    typed.releaseAll();
                    await nextFrames(page);
                    assert.equal(
                        await page.getByText('Typed artist').count(),
                        0,
                    );
                    assert.deepEqual(refreshed.sort(), ['album', 'artist']);
                },
            );

            await t.test(
                'a search announces every state in one status element',
                async (statusTest) => {
                    await page.goto(`${base}/search`);
                    let failMore = true;
                    const unroute = await routeSearches(
                        async ({ kind, offset }) => {
                            if (kind === 'album') return noAlbums;
                            if (offset !== '0' && failMore)
                                return {
                                    status: 503,
                                    json: { error: 'No more for now.' },
                                };
                            return {
                                json: {
                                    artists: [
                                        offset === '0'
                                            ? savedArtist
                                            : { ...savedArtist, id: id(64) },
                                    ],
                                    nextOffset: offset === '0' ? 25 : null,
                                },
                            };
                        },
                    );
                    statusTest.after(unroute);
                    const status = await artistsRegion
                        .getByRole('status')
                        .elementHandle();
                    assert.ok(status);
                    const announced = () =>
                        status.evaluate((element) =>
                            element.isConnected ? element.textContent : null,
                        );
                    const input = page.getByLabel('Artist or album');
                    await input.fill('announced');
                    await input.press('Enter');
                    await artistsRegion
                        .getByText('1 artist found', { exact: true })
                        .waitFor();
                    assert.equal(await announced(), '1 artist found');
                    await artistsRegion
                        .getByRole('button', { name: 'Load more artists' })
                        .click();
                    const retry = artistsRegion.getByRole('button', {
                        name: 'Retry artist search',
                    });
                    await retry.waitFor();
                    assert.equal(
                        await announced(),
                        'No more for now. Keeping previous results visible.',
                    );
                    failMore = false;
                    await retry.click();
                    await artistsRegion
                        .getByText('2 artists found', { exact: true })
                        .waitFor();
                    assert.equal(await announced(), '2 artists found');
                },
            );

            await t.test(
                'a search says once that some results could not be read',
                async (unreadTest) => {
                    await page.goto(`${base}/search`);
                    let unreadable = true;
                    const unroute = await routeSearches(
                        async ({ kind, offset }) => {
                            if (kind === 'album') return noAlbums;
                            return {
                                json: {
                                    artists: [
                                        offset === '0'
                                            ? savedArtist
                                            : { ...savedArtist, id: id(64) },
                                    ],
                                    nextOffset: offset === '0' ? 25 : null,
                                    cacheState: 'fresh',
                                    cachedAt: new Date().toISOString(),
                                    incomplete: unreadable,
                                },
                            };
                        },
                    );
                    unreadTest.after(unroute);
                    const text =
                        'Some artists from MusicBrainz could not be read.';
                    const note = artistsRegion.getByText(text, {
                        exact: true,
                    });
                    const input = page.getByLabel('Artist or album');
                    await input.fill('unreadable');
                    // Screen readers announce changes of an element that is
                    // there already, so it is on the page before its text.
                    const region = await artistsRegion
                        .locator('[data-slot="unreadable-note"]')
                        .elementHandle();
                    assert.ok(region);
                    assert.equal(await region.textContent(), '');
                    assert.equal(
                        await region.getAttribute('aria-live'),
                        'polite',
                    );
                    await input.press('Enter');
                    await note.waitFor();
                    assert.equal(await region.textContent(), text);

                    // Another page that lost an item does not announce it again.
                    const changes = await region.evaluateHandle((element) => {
                        const seen: MutationRecord[] = [];
                        new MutationObserver((records) =>
                            seen.push(...records),
                        ).observe(element, {
                            childList: true,
                            characterData: true,
                            subtree: true,
                        });
                        return seen;
                    });
                    await artistsRegion
                        .getByRole('button', { name: 'Load more artists' })
                        .click();
                    await artistsRegion
                        .getByText(/^2 artists found/u)
                        .waitFor();
                    assert.equal(await region.textContent(), text);
                    assert.equal(
                        await changes.evaluate((seen) => seen.length),
                        0,
                    );
                    assert.equal(
                        await page
                            .getByText(/albums from MusicBrainz could not/u)
                            .count(),
                        0,
                    );

                    // Fresh results without a loss take the note away.
                    unreadable = false;
                    await input.press('Enter');
                    await note.waitFor({ state: 'detached' });
                },
            );

            await t.test(
                'both search Retry buttons leave the focus in their section',
                async (focusTest) => {
                    await page.goto(`${base}/search`);
                    let offline = true;
                    let saved = false;
                    const unroute = await routeSearches(async ({ kind }) => {
                        if (kind === 'album') return noAlbums;
                        if (offline)
                            return { status: 503, json: { error: 'Offline.' } };
                        return {
                            json: {
                                artists: [savedArtist],
                                nextOffset: null,
                                ...(saved
                                    ? {
                                          cacheState: 'fresh',
                                          cachedAt: new Date().toISOString(),
                                      }
                                    : {}),
                            },
                        };
                    });
                    focusTest.after(unroute);
                    const focusInSection = () =>
                        artistsRegion.evaluate((region) =>
                            region.contains(document.activeElement),
                        );
                    const input = page.getByLabel('Artist or album');
                    const pressRetry = async (name: string) => {
                        await artistsRegion
                            .getByRole('button', { name })
                            .press('Enter');
                        await artistsRegion
                            .getByText(/^1 artist found/u)
                            .waitFor();
                        await artistsRegion
                            .getByRole('button', { name })
                            .waitFor({ state: 'detached' });
                    };
                    await input.fill('focused');
                    await input.press('Enter');
                    await artistsRegion.getByText('Offline.').waitFor();
                    offline = false;
                    saved = true;
                    await pressRetry('Retry artist search');
                    const afterSearchRetry = await focusInSection();

                    offline = true;
                    await input.press('Enter');
                    await artistsRegion
                        .getByText('Could not refresh')
                        .waitFor();
                    offline = false;
                    await pressRetry('Retry refreshing artists');
                    assert.deepEqual(
                        [afterSearchRetry, await focusInSection()],
                        [true, true],
                    );
                },
            );

            await t.test(
                'a failed submit falls back to saved results',
                async (fallbackTest) => {
                    await page.goto(`${base}/search`);
                    let offline = true;
                    const unroute = await routeSearches(
                        async ({ kind, refresh }) => {
                            assert.equal(refresh, true);
                            // Nothing is saved for the Albums.
                            if (kind === 'album')
                                return {
                                    status: 503,
                                    json: { error: 'Offline.' },
                                };
                            return {
                                json: {
                                    artists: [savedArtist],
                                    nextOffset: null,
                                    ...(offline
                                        ? {
                                              cacheState: 'stale',
                                              cachedAt: new Date(
                                                  Date.now() -
                                                      2 * 24 * 60 * 60 * 1000,
                                              ).toISOString(),
                                              refreshFailed: true,
                                          }
                                        : { cacheState: 'live' }),
                                },
                            };
                        },
                    );
                    fallbackTest.after(unroute);
                    const input = page.getByLabel('Artist or album');
                    await input.fill('fallback');
                    await input.press('Enter');
                    await artistsRegion
                        .getByText(
                            '1 artist found · Saved results from 2 days ago · Could not refresh Retry',
                            { exact: true },
                        )
                        .waitFor({ timeout: 5000 });
                    await artistsRegion
                        .getByText('Line artist', { exact: true })
                        .waitFor();
                    await page
                        .getByRole('button', { name: 'Retry album search' })
                        .waitFor();
                    offline = false;
                    await artistsRegion
                        .getByRole('button', {
                            name: 'Retry refreshing artists',
                        })
                        .click();
                    await artistsRegion
                        .getByText('1 artist found', { exact: true })
                        .waitFor();
                },
            );

            await t.test(
                'combined search, eligibility, artwork, paging and detail navigation',
                async () => {
                    await page.goto(`${base}/search`);
                    const input = page.getByLabel('Artist or album');
                    const searchButton = page.getByRole('button', {
                        name: 'Search',
                        exact: true,
                    });
                    assert.equal(await searchButton.isDisabled(), true);
                    await input.fill('radio kid');
                    assert.equal(await searchButton.isEnabled(), true);
                    assert.equal(
                        await searchButton.evaluate(
                            (button) =>
                                getComputedStyle(button).backgroundColor,
                        ),
                        'rgb(245, 242, 232)',
                    );
                    await searchButton.focus();
                    assert.equal(
                        await searchButton.evaluate(
                            (button) => getComputedStyle(button).outlineWidth,
                        ),
                        '3px',
                    );
                    await input.focus();
                    await input.evaluate((element) => {
                        if (!(element instanceof HTMLInputElement))
                            throw new Error('Search input is unavailable.');
                        element.setSelectionRange(3, 5);
                    });
                    const delay = await requestDelay(
                        page,
                        'keydown',
                        '/api/albums/search?',
                        () => input.press('Enter'),
                    );
                    assert.ok(delay < 950, `searched after ${delay} ms`);
                    await page
                        .getByRole('link', {
                            name: 'Kid A Radiohead · 2000',
                            exact: true,
                        })
                        .first()
                        .waitFor({ timeout: 20_000 });
                    assert.equal(
                        await input.evaluate(
                            (element) => element === document.activeElement,
                        ),
                        true,
                    );
                    assert.deepEqual(
                        await input.evaluate((element) => {
                            if (!(element instanceof HTMLInputElement))
                                throw new Error('Search input is unavailable.');
                            return [
                                element.selectionStart,
                                element.selectionEnd,
                            ];
                        }),
                        [3, 5],
                    );
                    assert.equal(
                        await page
                            .getByRole('link', {
                                name: 'Kid A Radiohead · 2000',
                            })
                            .count(),
                        2,
                    );
                    for (const title of [
                        'Live album',
                        'Compilation',
                        'Uncertain album',
                        'Unofficial album',
                    ]) {
                        assert.equal(
                            await page
                                .getByText(title, { exact: true })
                                .count(),
                            1,
                        );
                    }
                    for (const title of ['Pseudo only', 'An EP', 'A single']) {
                        assert.equal(
                            await page
                                .getByText(title, { exact: true })
                                .count(),
                            0,
                        );
                    }
                    assert.match(
                        requests
                            .filter((request) =>
                                request.path.endsWith('/release-group'),
                            )
                            .at(-1)?.query ?? '',
                        /artist:radio\*.*releasegroup:kid\*/u,
                    );
                    assert.match(
                        requests
                            .filter((request) =>
                                request.path.endsWith('/release-group'),
                            )
                            .at(-1)?.agent ?? '',
                        /Discfolio\/0\.1\.0/u,
                    );
                    await searchesDone(page);
                    const requestCount = requests.length;
                    // oxlint-disable-next-line discfolio/no-timed-waits -- longer than the search debounce, to prove that no second search follows
                    await page.waitForTimeout(1200);
                    assert.equal(requests.length, requestCount);
                    await page
                        .getByRole('img', { name: 'Album cover missing' })
                        .first()
                        .waitFor();
                    await page.waitForFunction((albumId) => {
                        const image = document.querySelector<HTMLImageElement>(
                            `.album-art[data-album-id="${albumId}"] img.album-art-image:not(.album-art-preload)`,
                        );
                        return image?.complete && image.naturalWidth > 0;
                    }, id(1));
                    failures = 1;
                    failureStatus = 500;
                    await (
                        await visible(page, 'button', 'Load more albums')
                    ).click();
                    await page
                        .getByText(/MusicBrainz returned HTTP 500/)
                        .waitFor();
                    assert.equal(
                        await page
                            .getByText('Live album', { exact: true })
                            .count(),
                        1,
                    );
                    await (
                        await visible(page, 'button', 'Retry album search')
                    ).click();
                    await page
                        .getByText('Another album', { exact: true })
                        .waitFor();
                    assert.equal(
                        requests
                            .filter((request) =>
                                request.path.endsWith('/release-group'),
                            )
                            .at(-1)?.offset,
                        '9',
                    );
                    await page
                        .getByRole('list', { name: 'Album results' })
                        .getByRole('listitem')
                        .first()
                        .locator('.album-art')
                        .click();
                    await visible(page, 'heading', 'Kid A');
                    assert.match(
                        new URL(page.url()).pathname,
                        new RegExp(`/albums/${id(1)}$`, 'u'),
                    );
                    const returnTo = new URL(
                        new URL(page.url()).searchParams.get('returnTo')!,
                        base,
                    );
                    assert.equal(returnTo.pathname, '/search');
                    assert.equal(returnTo.searchParams.get('q'), 'radio kid');
                    await (await visible(page, 'link', 'Back')).click();
                    await visible(page, 'heading', 'Search music');
                    assert.equal(
                        await page.getByLabel('Artist or album').inputValue(),
                        'radio kid',
                    );
                    await page
                        .getByRole('list', { name: 'Album results' })
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 20_000 });
                },
            );

            await t.test(
                'returning from an Album restores the unified query and results',
                async () => {
                    await page.goto(
                        `${base}/search?${new URLSearchParams({ q: 'radio kid' })}`,
                    );
                    const results = page.getByRole('list', {
                        name: 'Album results',
                    });
                    await results
                        .getByText('Live album', { exact: true })
                        .waitFor();
                    await results
                        .getByRole('link', { name: 'Kid A Radiohead · 2000' })
                        .first()
                        .click();
                    await visible(page, 'heading', 'Kid A');
                    await (await visible(page, 'link', 'Back')).click();
                    await visible(page, 'heading', 'Search music');
                    assert.equal(
                        await page.getByLabel('Artist or album').inputValue(),
                        'radio kid',
                    );
                    await results
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 20_000 });
                },
            );

            await t.test(
                'Search URL state accepts valid values and ignores invalid fields',
                async () => {
                    await page.goto(`${base}/search?q=radio`);
                    assert.equal(
                        await page.getByLabel('Artist or album').inputValue(),
                        'radio',
                    );

                    const params = new URLSearchParams({
                        q: 'x'.repeat(201),
                        album: 'kid',
                    });
                    await page.goto(`${base}/search?${params}`);
                    assert.equal(
                        await page.getByLabel('Artist or album').inputValue(),
                        '',
                    );

                    const bounded = 'x'.repeat(200);
                    await page.goto(
                        `${base}/search?${new URLSearchParams({
                            tab: 'unknown',
                            advanced: 'yes',
                            q: bounded,
                        })}`,
                    );
                    assert.equal(
                        await page.getByLabel('Artist or album').inputValue(),
                        bounded,
                    );
                    await page.goto(
                        `${base}/search?advanced=1&artist=radio&album=kid`,
                    );
                    assert.equal(
                        await page.getByLabel('Artist or album').inputValue(),
                        'radio kid',
                    );
                    await page.goto(
                        `${base}/search?${new URLSearchParams({
                            advanced: '1',
                            artist: 'x'.repeat(200),
                            album: 'kid',
                        })}`,
                    );
                    assert.equal(
                        await page.getByLabel('Artist or album').inputValue(),
                        '',
                    );
                },
            );

            await t.test(
                'typing debounce and reversed combined query words',
                async () => {
                    await page.goto(`${base}/search`);
                    const input = page.getByLabel('Artist or album');
                    const delay = await requestDelay(
                        page,
                        'input',
                        '/search?q=kid',
                        () => input.fill('kid radio'),
                    );
                    assert.ok(delay >= 950, `searched after ${delay} ms`);
                    await page
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 10_000 });
                    assert.match(
                        requests
                            .filter((request) =>
                                request.path.endsWith('/release-group'),
                            )
                            .at(-1)?.query ?? '',
                        /artist:kid\*.*releasegroup:radio\*/u,
                    );
                },
            );

            await t.test(
                'stale responses cannot overwrite a newer query',
                async () => {
                    await page.evaluate(() => {
                        const original = window.fetch.bind(window);
                        window.fetch = (input, init) => {
                            if (
                                typeof input === 'string' &&
                                input.includes('q=older')
                            ) {
                                return new Promise((resolveResponse) =>
                                    window.addEventListener(
                                        'release-stale-search',
                                        () =>
                                            resolveResponse(
                                                new Response(
                                                    JSON.stringify({
                                                        albums: [
                                                            {
                                                                id: '00000000-0000-4000-8000-000000000099',
                                                                title: 'Stale album',
                                                                artist: 'Old',
                                                                year: null,
                                                            },
                                                        ],
                                                        nextOffset: null,
                                                    }),
                                                    {
                                                        headers: {
                                                            'Content-Type':
                                                                'application/json',
                                                        },
                                                    },
                                                ),
                                            ),
                                    ),
                                );
                            }
                            return original(input, init);
                        };
                    });
                    const input = page.getByLabel('Artist or album');
                    await input.fill('older');
                    await input.press('Enter');
                    await page
                        .getByText(/Searching MusicBrainz for artists/u)
                        .waitFor();
                    await input.fill('radio kid');
                    await input.press('Enter');
                    await page
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 10_000 });
                    await page.evaluate(() =>
                        window.dispatchEvent(new Event('release-stale-search')),
                    );
                    await nextFrames(page);
                    assert.equal(
                        await page
                            .getByText('Stale album', { exact: true })
                            .count(),
                        0,
                    );
                    assert.equal(
                        await page
                            .getByText('Live album', { exact: true })
                            .count(),
                        1,
                    );
                },
            );

            await t.test(
                'errors and rate limits are clear and retryable',
                async () => {
                    // No request of the last search may take the failure, nor
                    // the album search that starts with the artist search.
                    await searchesDone(page);
                    failures = 1;
                    failingPath = '/artist';
                    failureStatus = 500;
                    const input = page.getByLabel('Artist or album');
                    await input.fill('fault');
                    await input.press('Enter');
                    await page
                        .getByText(/MusicBrainz returned HTTP 500/)
                        .waitFor({ timeout: 10_000 });
                    await (
                        await visible(page, 'button', 'Retry artist search')
                    ).click();
                    failingPath = '';
                    await page
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 10_000 });

                    let rateLimited = true;
                    await page.route(
                        '**/api/artists/search?*',
                        async (route) => {
                            const query = new URL(
                                route.request().url(),
                            ).searchParams.get('q');
                            if (query !== 'throttle') return route.continue();
                            if (rateLimited) {
                                rateLimited = false;
                                await route.fulfill({
                                    status: 503,
                                    json: {
                                        error: 'MusicBrainz is busy or rate-limiting requests. Please retry later.',
                                    },
                                });
                            } else
                                await route.fulfill({
                                    json: {
                                        artists: [],
                                        nextOffset: null,
                                    },
                                });
                        },
                    );
                    await input.fill('throttle');
                    await input.press('Enter');
                    await page
                        .getByText(/MusicBrainz is busy or rate-limiting/)
                        .waitFor({ timeout: 15_000 });
                    await (
                        await visible(page, 'button', 'Retry artist search')
                    ).click();
                    await page
                        .getByText('No artists found', { exact: true })
                        .waitFor({ timeout: 10_000 });
                    await page.unroute('**/api/artists/search?*');
                },
            );
            await t.test(
                'Library survives restart and supports offline edits and confirmed removal',
                async () => {
                    await page.goto(`${base}/albums/${id(1)}`);
                    await visible(page, 'heading', 'Kid A');
                    const owned = page.locator('form').filter({
                        has: page.getByText(
                            'Digital means owned or downloaded music, not streaming access alone.',
                        ),
                    });
                    await openStandard(page, 'Library');
                    await owned
                        .getByLabel('Standard edition', { exact: true })
                        .check();
                    await page.setViewportSize({ width: 390, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(await fitsWindow(page), true);
                    await owned.getByLabel('Vinyl/LP').focus();
                    await page.keyboard.press('Space');
                    assert.equal(
                        await owned.getByLabel('Vinyl/LP').isChecked(),
                        true,
                    );
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    await page.setViewportSize({ width: 1280, height: 900 });
                    await owned.getByLabel('CD', { exact: true }).check();
                    await page.route(
                        `**/api/albums/${id(1)}/selections`,
                        async (route) => {
                            if (route.request().method() === 'PUT') {
                                await route.fulfill({
                                    status: 500,
                                    contentType: 'application/json',
                                    body: JSON.stringify({
                                        error: 'Storage failed.',
                                    }),
                                });
                            } else await route.continue();
                        },
                    );
                    await (
                        await visible(page, 'button', 'Save selections')
                    ).click();
                    await page
                        .getByRole('alert')
                        .getByText('Storage failed.')
                        .waitFor();
                    await waitForNavigationCount(page, 'library', '0 albums');
                    await page.unroute(`**/api/albums/${id(1)}/selections`);
                    await (
                        await visible(page, 'button', 'Save selections')
                    ).click();
                    await page.getByText('Library selections saved.').waitFor();
                    await page
                        .getByRole('link', {
                            name: 'Library',
                            description: '1 album',
                        })
                        .waitFor();
                    await page.goto(base);
                    await page.getByRole('link', { name: /Kid A/u }).waitFor();

                    await stopApp(child!, () => logs);
                    child = startApp();
                    attachLogs(child);
                    await waitForServer(base, child, { logs: () => logs });
                    failures = 50;
                    failureStatus = 500;
                    await page.goto(base);
                    await page.getByRole('link', { name: /Kid A/u }).click();
                    await visible(page, 'heading', 'Kid A');
                    await openStandard(page, 'Library');
                    await owned.getByLabel('Vinyl/LP').uncheck();
                    await owned.getByLabel('Digital').check();
                    page.once('dialog', (dialog) => dialog.accept());
                    await (
                        await visible(page, 'button', 'Save selections')
                    ).click();
                    await page.getByText('Library selections saved.').waitFor();
                    await page.reload();
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    assert.equal(
                        await owned.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await owned
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', async (dialog) => {
                        assert.match(
                            dialog.message(),
                            /deselected unspecified-release Copies/u,
                        );
                        await dialog.dismiss();
                    });
                    await (
                        await visible(page, 'button', 'Save selections')
                    ).click();
                    await page.reload();
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await owned
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await (
                        await visible(page, 'button', 'Save selections')
                    ).click();
                    await page.getByText('Library selections saved.').waitFor();
                    await page.goto(base);
                    await visible(page, 'heading', 'Your library is empty');
                    await page
                        .getByRole('link', {
                            name: 'Library',
                            description: '0 albums',
                        })
                        .waitFor();
                    let emptyLibraryRequests = 0;
                    await page.route('**/api/library', async (route) => {
                        emptyLibraryRequests += 1;
                        await route.fulfill({ json: [] });
                    });
                    try {
                        await page.goto(`${base}/?format=cd`);
                        await visible(page, 'heading', 'Your library is empty');
                        assert.ok(emptyLibraryRequests > 0);
                        assert.equal(
                            new URL(page.url()).searchParams.get('format'),
                            'cd',
                        );
                        const emptyFormat = page
                            .getByRole('tablist', { name: 'Format' })
                            .getByRole('tab', { name: 'CD', exact: true });
                        assert.equal(
                            await emptyFormat.getAttribute('aria-selected'),
                            'true',
                        );
                        assert.equal(
                            await page.getByText('No albums match').count(),
                            0,
                        );
                        await page.getByText('All', { exact: true }).click();
                        await page.waitForURL(base);
                        await visible(page, 'heading', 'Your library is empty');
                    } finally {
                        await page.unroute('**/api/library');
                    }
                    failures = 0;
                },
            );
            await t.test(
                'Wishlist persists and stays independent of Library while offline',
                async () => {
                    await page.goto(`${base}/albums/${id(1)}`);
                    await visible(page, 'heading', 'Kid A');
                    const owned = page.getByRole('dialog').locator('form');
                    const wish = page.getByRole('dialog').locator('form');
                    await openStandard(page, 'Wishlist');
                    await page.setViewportSize({ width: 390, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(await fitsWindow(page), true);
                    await wish.getByLabel('Digital').focus();
                    await page.keyboard.press('Space');
                    assert.equal(
                        await wish.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await page.keyboard.press('Space');
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    await page.setViewportSize({ width: 1280, height: 900 });
                    await wish
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    await page
                        .getByRole('link', {
                            name: 'Wishlist',
                            description: '1 album',
                        })
                        .waitFor();
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).check();
                    await owned
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page.getByText('Library selections saved.').waitFor();
                    await page
                        .getByRole('link', {
                            name: 'Library',
                            description: '1 album',
                        })
                        .waitFor();
                    await page
                        .getByRole('link', {
                            name: 'Wishlist',
                            description: '1 album',
                        })
                        .waitFor();
                    await openStandard(page, 'Wishlist');
                    await wish.getByLabel('CD', { exact: true }).check();
                    await wish.getByLabel('Vinyl/LP').check();
                    await wish
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    await page.goto(`${base}/albums/${id(10)}`);
                    await visible(page, 'heading', 'Another album');
                    await openStandard(page, 'Wishlist');
                    await page
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    await page
                        .getByRole('link', {
                            name: 'Wishlist',
                            description: '2 albums',
                        })
                        .waitFor();
                    await page.goto(`${base}/wishlist`);
                    const cards = page
                        .getByRole('list', { name: 'Wishlist albums' })
                        .getByRole('listitem');
                    await cards.first().waitFor();
                    assert.equal(await cards.count(), 2);
                    assert.match(
                        await cards.nth(0).innerText(),
                        /Another album.*Any format/su,
                    );
                    assert.match(
                        await cards.nth(1).innerText(),
                        /Kid A.*CD, Vinyl\/LP/su,
                    );

                    await stopApp(child!, () => logs);
                    child = startApp();
                    attachLogs(child);
                    await waitForServer(base, child, { logs: () => logs });
                    failures = 50;
                    await page.goto(`${base}/wishlist`);
                    await page.getByRole('link', { name: /Kid A/u }).click();
                    await visible(page, 'heading', 'Kid A');
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await wish
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    assert.equal(
                        await wish.getByLabel('Vinyl/LP').isChecked(),
                        true,
                    );
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await openStandard(page, 'Wishlist');
                    await wish.getByLabel('Vinyl/LP').uncheck();
                    await wish.getByLabel('Digital').check();
                    await wish
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    await page.reload();
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await wish.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );

                    await owned
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await owned
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page.getByText('Library selections saved.').waitFor();
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).check();
                    await owned
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page.getByText('Library selections saved.').waitFor();
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await wish
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    await openStandard(page, 'Library');
                    await owned
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await owned
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page.getByText('Library selections saved.').waitFor();

                    await openStandard(page, 'Wishlist');
                    page.once('dialog', async (dialog) => {
                        assert.match(
                            dialog.message(),
                            /deselected unspecified-release Wishlist preferences/u,
                        );
                        await dialog.dismiss();
                    });
                    await wish
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    await wish
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page.reload();
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await wish
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    await page.goto(`${base}/wishlist`);
                    assert.equal(
                        await page
                            .getByRole('link', { name: /Kid A/u })
                            .count(),
                        0,
                    );
                    failures = 0;
                },
            );
            await t.test(
                'marking a wishlisted standard edition owned can remove its wish',
                async () => {
                    await page.goto(`${base}/albums/${id(9)}`);
                    await visible(page, 'heading', 'Unofficial album');
                    const owned = page.getByRole('dialog').locator('form');
                    const wish = owned;
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned
                            .getByLabel('Remove Standard edition from Wishlist')
                            .count(),
                        0,
                    );
                    page.once('dialog', (dialog) => dialog.accept());
                    await openStandard(page, 'Wishlist');
                    await wish.getByLabel('Digital').check();
                    await wish
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).check();
                    const removeWish = owned.getByLabel(
                        'Remove Standard edition from Wishlist',
                    );
                    assert.equal(await removeWish.isChecked(), false);
                    for (const width of [390, 768, 1280]) {
                        await page.setViewportSize({ width, height: 900 });
                        assert.equal(await removeWish.isVisible(), true);
                        assert.equal(await fitsWindow(page), true);
                    }
                    await page.setViewportSize({ width: 390, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(await fitsWindow(page), true);
                    await owned
                        .getByLabel('Standard edition', { exact: true })
                        .focus();
                    await page.keyboard.press('Tab');
                    assert.equal(
                        await removeWish.evaluate(
                            (element) => element === document.activeElement,
                        ),
                        true,
                    );
                    assert.notEqual(
                        await removeWish.evaluate(
                            (element) => getComputedStyle(element).outlineStyle,
                        ),
                        'none',
                    );
                    await page.keyboard.press('Space');
                    assert.equal(await removeWish.isChecked(), true);
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    await page.setViewportSize({ width: 1280, height: 900 });
                    await owned
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page.getByText('Library selections saved.').waitFor();
                    await page.reload();
                    await visible(page, 'heading', 'Unofficial album');
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await page
                        .getByText('Not in your Wishlist')
                        .waitFor({ state: 'attached' });
                    await owned
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await owned
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await page.getByText('Library selections saved.').waitFor();
                },
            );
            await t.test(
                'Edition wish removal is optional and edition-specific',
                async () => {
                    await page.goto(`${base}/albums/${id(9)}`);
                    await visible(page, 'heading', 'Unofficial album');
                    const dialog = page.getByRole('dialog');
                    await openStandard(page, 'Wishlist');
                    await dialog.getByLabel('Digital').check();
                    const standard = dialog.getByRole('group', {
                        name: 'Standard edition',
                    });
                    const unknown = dialog.getByRole('group', {
                        name: 'Unknown edition',
                    });
                    await dialog
                        .getByLabel('Unknown edition', { exact: true })
                        .check();
                    await unknown.getByLabel('CD', { exact: true }).check();
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    await openAlbumActions(page);
                    await page
                        .getByRole('menuitem', { name: 'Manage Library' })
                        .click();
                    await dialog
                        .getByLabel('Unknown edition', { exact: true })
                        .check();
                    await unknown.getByLabel('Vinyl/LP').check();
                    await unknown
                        .getByLabel('Remove Unknown edition from Wishlist')
                        .check();
                    await dialog
                        .getByLabel('Standard edition', { exact: true })
                        .check();
                    await standard.getByLabel('Digital').check();
                    assert.equal(
                        await standard
                            .getByLabel('Remove Standard edition from Wishlist')
                            .isChecked(),
                        false,
                    );
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    await page.reload();
                    await visible(page, 'heading', 'Unofficial album');
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await dialog
                            .getByLabel('Unknown edition', { exact: true })
                            .isChecked(),
                        false,
                    );
                    assert.equal(
                        await standard.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await dialog
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    await openAlbumActions(page);
                    await page
                        .getByRole('menuitem', { name: 'Manage Library' })
                        .click();
                    await dialog
                        .getByLabel('Unknown edition', { exact: true })
                        .uncheck();
                    await dialog
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                },
            );
            await t.test(
                'Edition selection saves fail atomically and can be retried',
                async () => {
                    const albumId = id(9);
                    await page.goto(base + '/albums/' + albumId);
                    await visible(page, 'heading', 'Unofficial album');
                    let dialog = await openEditionSelections(page, 'Wishlist');
                    const standardWish = dialog.getByRole('group', {
                        name: 'Standard edition',
                    });
                    await dialog
                        .getByLabel('Standard edition', { exact: true })
                        .check();
                    await standardWish.getByLabel('Digital').check();
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });

                    dialog = await openEditionSelections(page, 'Wishlist');
                    await dialog
                        .getByLabel('Unknown edition', { exact: true })
                        .check();
                    const unknownWish = dialog.getByRole('group', {
                        name: 'Unknown edition',
                    });
                    await unknownWish.getByLabel('CD', { exact: true }).check();
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });

                    dialog = await openEditionSelections(page, 'Library');
                    const unknownOwned = dialog.getByRole('group', {
                        name: 'Unknown edition',
                    });
                    await dialog
                        .getByLabel('Unknown edition', { exact: true })
                        .check();
                    await unknownOwned
                        .getByLabel('CD', { exact: true })
                        .check();
                    await unknownOwned
                        .getByLabel('Remove Unknown edition from Wishlist')
                        .check();
                    const selectionsRoute =
                        '**/api/albums/' + albumId + '/selections';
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
                        .getByText('Storage unavailable.')
                        .waitFor();
                    assert.equal(
                        (
                            await (
                                await page.request.get(base + '/api/library')
                            ).json()
                        ).some((item: { id: string }) => item.id === albumId),
                        false,
                    );
                    assert.equal(
                        (
                            await (
                                await page.request.get(base + '/api/wishlist')
                            ).json()
                        ).filter((item: { id: string }) => item.id === albumId)
                            .length,
                        2,
                    );
                    await page.unroute(selectionsRoute);
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    await page.getByText('Library selections saved.').waitFor();
                    const library = await (
                        await page.request.get(base + '/api/library')
                    ).json();
                    assert.deepEqual(
                        library.find(
                            (item: { id: string; editionName?: string }) =>
                                item.id === albumId &&
                                item.editionName === 'Unknown edition',
                        ).formats,
                        ['cd'],
                    );
                    const wishlist = await (
                        await page.request.get(base + '/api/wishlist')
                    ).json();
                    assert.equal(
                        wishlist.some(
                            (item: { id: string; editionName?: string }) =>
                                item.id === albumId &&
                                item.editionName === 'Unknown edition',
                        ),
                        false,
                    );
                },
            );
            await t.test(
                'a lost Edition save response requires a reload when state cannot be confirmed',
                async () => {
                    const albumId = id(9);
                    await page.goto(base + '/albums/' + albumId);
                    await visible(page, 'heading', 'Unofficial album');
                    let dialog = await openEditionSelections(page, 'Library');
                    const standard = dialog.getByRole('group', {
                        name: 'Standard edition',
                    });
                    await dialog
                        .getByLabel('Standard edition', { exact: true })
                        .check();
                    await standard.getByLabel('CD', { exact: true }).check();
                    await standard
                        .getByLabel('Remove Standard edition from Wishlist')
                        .check();
                    const selectionsRoute =
                        '**/api/albums/' + albumId + '/selections';
                    await page.route(selectionsRoute, async (route) => {
                        if (route.request().method() === 'PUT') {
                            await route.fetch();
                            await route.abort();
                        } else if (route.request().method() === 'GET') {
                            await route.fulfill({
                                status: 503,
                                json: { error: 'Read failed.' },
                            });
                        } else await route.continue();
                    });
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog
                        .getByRole('alert')
                        .getByText(/Wishlist state could not be confirmed/u)
                        .waitFor();
                    assert.equal(
                        await dialog
                            .getByRole('button', { name: 'Save selections' })
                            .isDisabled(),
                        true,
                    );
                    await page.unroute(selectionsRoute);
                    await dialog
                        .getByRole('button', { name: 'Reload page' })
                        .click();
                    await visible(page, 'heading', 'Unofficial album');
                    dialog = await openStandard(page, 'Library');
                    assert.equal(
                        await dialog
                            .getByRole('group', { name: 'Standard edition' })
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    assert.equal(
                        await dialog
                            .getByLabel('Remove Standard edition from Wishlist')
                            .count(),
                        0,
                    );
                    dialog = await openEditionSelections(page, 'Wishlist');
                    assert.equal(
                        await dialog
                            .getByLabel('Standard edition', { exact: true })
                            .isChecked(),
                        false,
                    );
                    await dialog.getByRole('button', { name: 'Close' }).click();
                },
            );
            await t.test(
                'Editions are derived and cannot be created by hand',
                async () => {
                    await page.goto(base + '/albums/' + id(1));
                    await visible(page, 'heading', 'Kid A');
                    const editions = page.getByRole('region', {
                        name: 'Editions',
                        exact: true,
                    });
                    await editions
                        .getByRole('heading', {
                            name: 'Standard edition',
                            exact: true,
                        })
                        .waitFor();
                    assert.equal(
                        await editions
                            .getByRole('button', { name: 'Add edition' })
                            .count(),
                        0,
                    );
                    const dialog = await openEditionSelections(
                        page,
                        'Wishlist',
                    );
                    assert.equal(
                        await dialog.getByLabel('New Edition name').count(),
                        0,
                    );
                    await dialog.getByRole('button', { name: 'Close' }).click();
                },
            );
            await t.test(
                'personal released-format evidence is no longer exposed',
                async () => {
                    await page.goto(`${base}/albums/${id(1)}`);
                    await visible(page, 'heading', 'Kid A');
                    assert.equal(
                        await page
                            .getByRole('button', {
                                name: 'Edit released-format evidence',
                            })
                            .count(),
                        0,
                    );
                    assert.equal(
                        await page
                            .getByText(/Known released formats:/u)
                            .count(),
                        0,
                    );
                    const response = await page.request.get(
                        `${base}/api/albums/${id(1)}/editions`,
                    );
                    const body = await response.json();
                    assert.equal('userFormats' in body, false);
                    assert.equal(
                        body.editions.some(
                            (edition: object) => 'userFormats' in edition,
                        ),
                        false,
                    );
                },
            );
            await t.test(
                'refresh is explicit and keeps wishes on their derived Edition',
                async () => {
                    const albumId = id(11);
                    assert.equal(
                        (
                            await page.request.post(
                                base + '/api/albums/' + albumId + '/refresh',
                            )
                        ).status(),
                        404,
                    );
                    await page.goto(base + '/albums/' + albumId);
                    await visible(page, 'heading', 'Refresh album');
                    let dialog = await openStandard(page, 'Wishlist');
                    const standardWish = dialog.getByRole('group', {
                        name: 'Standard edition',
                    });
                    await standardWish.getByLabel('Digital').check();
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    const releases = page.getByRole('region', {
                        name: 'Releases',
                    });
                    await releases
                        .getByRole('heading', { name: 'Kid A' })
                        .waitFor();
                    await releases
                        .getByRole('region', {
                            name: 'Standard edition',
                            exact: true,
                        })
                        .getByRole('heading', { name: 'Kid A', level: 4 })
                        .waitFor();
                    assert.equal(
                        await releases
                            .getByRole('combobox', {
                                name: 'Edition',
                                exact: true,
                            })
                            .count(),
                        0,
                    );
                    const artworkUrl =
                        base + '/api/albums/' + albumId + '/artwork';
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        pixel,
                    );
                    const heroArtwork = page.locator(
                        '.album-hero .album-art img.album-art-image:not(.album-art-preload)',
                    );
                    await heroArtwork.waitFor();
                    refreshedAlbum = true;
                    refreshedRelease = true;
                    updatedArtwork = true;
                    await releases
                        .getByText('Loading releases...')
                        .waitFor({ state: 'hidden' });
                    const countBeforeReload = releaseRequests;
                    const cachedOnVisit = page.waitForResponse(
                        (response) =>
                            response
                                .url()
                                .includes(
                                    '/albums/' + albumId + '/releases?',
                                ) && response.request().method() === 'GET',
                    );
                    await page.reload();
                    await visible(page, 'heading', 'Refresh album');
                    await cachedOnVisit;
                    assert.equal(releaseRequests, countBeforeReload);
                    await releases
                        .getByRole('heading', { name: 'Kid A' })
                        .waitFor();
                    await releases
                        .getByRole('region', {
                            name: 'Standard edition',
                            exact: true,
                        })
                        .getByRole('heading', { name: 'Kid A', level: 4 })
                        .waitFor();
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        pixel,
                    );
                    await page.setViewportSize({ width: 390, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(await fitsWindow(page), true);
                    await page.getByLabel('Album actions').focus();
                    await page.keyboard.press('Enter');
                    const refreshMetadata = page.getByRole('menuitem', {
                        name: 'Refresh album metadata',
                    });
                    await refreshMetadata.focus();
                    await page.keyboard.press('Enter');
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    for (const width of [320, 768, 1280]) {
                        await page.setViewportSize({ width, height: 900 });
                        assert.equal(
                            await fitsWindow(page),
                            true,
                            'Album detail should fit at ' + width + 'px',
                        );
                    }
                    await page
                        .getByText('Catalog metadata refreshed.')
                        .waitFor({ timeout: 30_000 });
                    await visible(page, 'heading', 'Updated album');
                    await releases
                        .getByRole('heading', { name: 'Updated release' })
                        .waitFor();
                    await releases
                        .getByRole('tabpanel')
                        .getByRole('list', { name: 'Release details' })
                        .getByRole('listitem')
                        .filter({ hasText: /^Cassette$/u })
                        .waitFor();
                    assert.equal(
                        await releases
                            .getByText(/Catalog results may be incomplete/u)
                            .count(),
                        0,
                    );
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        editionPixel,
                    );
                    await page.reload();
                    await heroArtwork.waitFor();
                    assert.equal(await imageLoads(heroArtwork), true);
                    await page.goto(base + '/wishlist');
                    await page.goto(base + '/albums/' + albumId);
                    await heroArtwork.waitFor();
                    assert.equal(await imageLoads(heroArtwork), true);
                    dialog = await openStandard(page, 'Wishlist');
                    assert.equal(
                        await dialog
                            .getByRole('group', { name: 'Standard edition' })
                            .getByLabel('Digital')
                            .isChecked(),
                        true,
                    );
                    await dialog.getByRole('button', { name: 'Close' }).click();
                    const refreshed = async () => {
                        const last = page.waitForResponse(
                            async (response) =>
                                response.url().endsWith('/refresh') &&
                                (await response.json()).next === null,
                        );
                        await openAlbumMenuItem(page, 'Refresh album metadata');
                        await last;
                        await page
                            .getByText(/^(?:Refreshing|Checking) .*\.\.\.$/u)
                            .waitFor({ state: 'detached' });
                    };
                    const refreshMessage = page.getByText(
                        /^Catalog refresh (?:is incomplete|finished, but)/u,
                    );
                    const keepsCassette = () =>
                        releases
                            .getByRole('tabpanel')
                            .getByRole('list', { name: 'Release details' })
                            .getByRole('listitem')
                            .filter({ hasText: /^Cassette$/u })
                            .waitFor();
                    // MusicBrainz does not know the format, so nothing was
                    // lost.
                    for (const mode of ['missing', 'blank'] as const) {
                        mediaMode = mode;
                        await refreshed();
                        assert.equal(await refreshMessage.count(), 0, mode);
                        await keepsCassette();
                    }
                    mediaMode = 'unreadable';
                    await refreshed();
                    assert.equal(
                        await refreshMessage.textContent(),
                        'Catalog refresh finished, but some details from MusicBrainz could not be read.',
                    );
                    await keepsCassette();
                    // A cover that failed to load can be retried.
                    artworkOffline = true;
                    await refreshed();
                    assert.equal(
                        await refreshMessage.textContent(),
                        'Catalog refresh is incomplete. Some information could not be updated; please retry.',
                    );
                    artworkOffline = false;
                    mediaMode = 'unsupported';
                    await refreshed();
                    assert.equal(await refreshMessage.count(), 0);
                    await releases
                        .getByText('Released formats unknown')
                        .waitFor();
                    mediaMode = 'normal';
                    for (const mode of ['partial', 'missing-id'] as const) {
                        creditMode = mode;
                        const response = await page.request.post(
                            base + '/api/albums/' + albumId + '/refresh',
                        );
                        assert.equal((await response.json()).incomplete, true);
                        const metadata = await page.request.get(
                            base + '/api/albums/' + albumId + '/editions',
                        );
                        const body = await metadata.json();
                        assert.equal(
                            body.album.artist,
                            'Radiohead & Collaborator',
                        );
                        assert.equal(body.album.credits[0].id, id(90));
                        assert.equal(body.album.credits[1].id, id(91));
                    }
                    creditMode = 'normal';
                    refreshedAlbum = false;
                    refreshedRelease = false;
                    updatedArtwork = false;
                },
            );
            await t.test(
                'saved Edition selections remain editable while a refresh is waiting',
                async () => {
                    const albumId = id(11);
                    await page.goto(base + '/albums/' + albumId);
                    await visible(page, 'heading', 'Updated album');
                    let releaseGate: () => void = () => {};
                    const gate = new Promise<void>((resolveGate) => {
                        releaseGate = resolveGate;
                    });
                    await page.route(
                        '**/api/albums/*/refresh',
                        async (route) => {
                            await gate;
                            await route.continue();
                        },
                    );
                    refreshedAlbum = true;
                    await openAlbumMenuItem(page, 'Refresh album metadata');
                    await page
                        .getByText('Refreshing catalog metadata...')
                        .waitFor();
                    let dialog = await openStandard(page, 'Wishlist');
                    const standardWish = dialog.getByRole('group', {
                        name: 'Standard edition',
                    });
                    await standardWish
                        .getByLabel('Cassette', { exact: true })
                        .check();
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    await page
                        .getByText('Wishlist selections saved.')
                        .waitFor();
                    releaseGate();
                    await page
                        .getByText('Catalog metadata refreshed.')
                        .waitFor({ timeout: 30_000 });
                    await page.unroute('**/api/albums/*/refresh');
                    await page.reload();
                    dialog = await openStandard(page, 'Wishlist');
                    assert.equal(
                        await dialog
                            .getByRole('group', { name: 'Standard edition' })
                            .getByRole('checkbox', {
                                name: 'Cassette',
                                exact: true,
                            })
                            .isChecked(),
                        true,
                    );
                    await dialog.getByRole('button', { name: 'Close' }).click();
                    refreshedAlbum = false;
                },
            );
            await t.test(
                'failed and incomplete refresh retain editable Edition selections and can be retried',
                async () => {
                    const albumId = id(11);
                    await page.goto(base + '/albums/' + albumId);
                    await visible(page, 'heading', 'Updated album');
                    const releases = page.getByRole('region', {
                        name: 'Releases',
                    });
                    const artworkUrl =
                        base + '/api/albums/' + albumId + '/artwork';
                    failLaterReleasePage = true;
                    refreshedRelease = true;
                    updatedArtwork = true;
                    await openAlbumMenuItem(page, 'Refresh album metadata');
                    await page
                        .getByText(/Catalog refresh is incomplete/u)
                        .waitFor({ timeout: 30_000 });
                    const cursorKey = 'discfolio-refresh:' + albumId;
                    const cursor = await page.evaluate(
                        (key) =>
                            JSON.parse(sessionStorage.getItem(key) ?? 'null'),
                        cursorKey,
                    );
                    assert.equal(cursor.phase, 'releases');
                    assert.equal(cursor.offset, 1);
                    await releases
                        .getByRole('heading', { name: 'Updated release' })
                        .waitFor();
                    failLaterReleasePage = false;
                    refreshedRelease = false;
                    failReleasePages = true;
                    artworkOffline = true;
                    await openAlbumMenuItem(page, 'Refresh album metadata');
                    await page
                        .getByText(/Catalog refresh is incomplete/u)
                        .waitFor({ timeout: 30_000 });
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        editionPixel,
                    );
                    let dialog = await openStandard(page, 'Wishlist');
                    const standardWish = dialog.getByRole('group', {
                        name: 'Standard edition',
                    });
                    await standardWish
                        .getByLabel('Cassette', { exact: true })
                        .check();
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    failures = 50;
                    await openAlbumMenuItem(page, 'Refresh album metadata');
                    await page
                        .getByRole('alert')
                        .getByText(/MusicBrainz returned HTTP 500/u)
                        .waitFor({ timeout: 30_000 });
                    await page.reload();
                    await visible(page, 'heading', 'Refresh album');
                    assert.equal(
                        await page.evaluate(
                            (key) =>
                                JSON.parse(
                                    sessionStorage.getItem(key) ?? 'null',
                                ).offset,
                            cursorKey,
                        ),
                        1,
                    );
                    dialog = await openStandard(page, 'Wishlist');
                    const reloadedWish = dialog.getByRole('group', {
                        name: 'Standard edition',
                    });
                    assert.equal(
                        await reloadedWish
                            .getByLabel('Cassette', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await reloadedWish.getByLabel('Digital').uncheck();
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    failures = 0;
                    failReleasePages = false;
                    artworkOffline = false;
                    updatedArtwork = false;
                    await openAlbumMenuItem(page, 'Refresh album metadata');
                    await page
                        .getByText('Catalog metadata refreshed.')
                        .waitFor({ timeout: 30_000 });
                },
            );
            await t.test(
                'unsaved artwork remains available offline after an Edition is collected',
                async () => {
                    const albumId = id(3);
                    const artworkUrl =
                        base + '/api/albums/' + albumId + '/artwork';
                    assert.equal(
                        (await page.request.get(artworkUrl)).status(),
                        200,
                    );
                    assert.equal(
                        artworkRequests.some((path) => path.includes(albumId)),
                        true,
                    );
                    await page.goto(base + '/albums/' + albumId);
                    await visible(page, 'heading', 'Live album');
                    let dialog = await openEditionSelections(page, 'Wishlist');
                    await dialog
                        .getByLabel('Standard edition', { exact: true })
                        .check();
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    const image = page.locator('.album-hero .album-art img');
                    await image.waitFor();
                    await page.waitForFunction(() => {
                        const img = document.querySelector<HTMLImageElement>(
                            '.album-hero .album-art img',
                        );
                        return img?.complete && img.naturalWidth > 0;
                    });
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        pixel,
                    );
                    await stopApp(child!, () => logs);
                    child = startApp();
                    attachLogs(child);
                    await waitForServer(base, child, { logs: () => logs });
                    artworkOffline = true;
                    await page.goto(base + '/wishlist');
                    await page
                        .getByRole('link', { name: /Live album/u })
                        .click();
                    await visible(page, 'heading', 'Live album');
                    await page.waitForFunction(() => {
                        const img = document.querySelector<HTMLImageElement>(
                            '.album-hero .album-art img',
                        );
                        return img?.complete && img.naturalWidth > 0;
                    });
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        pixel,
                    );
                    dialog = await openEditionSelections(page, 'Wishlist');
                    await dialog
                        .getByLabel('Standard edition', { exact: true })
                        .uncheck();
                    page.once('dialog', (confirmation) =>
                        confirmation.accept(),
                    );
                    await dialog
                        .getByRole('button', { name: 'Save selections' })
                        .click();
                    await dialog.waitFor({ state: 'hidden' });
                    assert.equal(
                        (
                            await (
                                await page.request.get(base + '/api/wishlist')
                            ).json()
                        ).some((item: { id: string }) => item.id === albumId),
                        false,
                    );
                    artworkOffline = false;
                    releaseArtworkAvailable = false;
                },
            );
            for (let index = 1; index < requests.length; index += 1) {
                if (
                    requests[index]!.generation ===
                    requests[index - 1]!.generation
                )
                    assert.ok(
                        requests[index]!.at - requests[index - 1]!.at >= 950,
                        JSON.stringify([requests[index - 1], requests[index]]),
                    );
            }
            assert.ok(
                (await readdir(config)).every((name) =>
                    name.startsWith('discfolio.sqlite'),
                ),
            );
            await context.close();
        } finally {
            await browser?.close();
            if (child && child.exitCode === null && child.signalCode === null)
                await stopApp(child, () => logs);
            await new Promise<void>((resolveClose, reject) =>
                catalog.close((error) =>
                    error ? reject(error) : resolveClose(),
                ),
            );
            await rm(directory, { recursive: true, force: true });
        }
    },
);
