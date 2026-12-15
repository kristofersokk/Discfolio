import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';
import { Migration001CreateLibrary } from '../migrations/001-create-library.ts';
import { Migration002CreateWishlist } from '../migrations/002-create-wishlist.ts';
import { Migration003CreateNamedEditions } from '../migrations/003-create-named-editions.ts';
import { Migration004AddFormatEvidence } from '../migrations/004-add-format-evidence.ts';
import { Migration005CatalogReleases } from '../migrations/005-catalog-releases.ts';
import { Migration006CacheArtwork } from '../migrations/006-cache-artwork.ts';
import { Migration007SaveAlbumEligibility } from '../migrations/007-save-album-eligibility.ts';
import { Migration008BindRefreshProgress } from '../migrations/008-bind-refresh-progress.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const evidenceOnly =
    process.env.DISCFOLIO_BROWSER_CASE === 'released-format-evidence';
const id = (number: number) =>
    `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`;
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

async function waitForApp(
    url: string,
    child: ChildProcess,
    logs: () => string,
) {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
        if (child.exitCode !== null)
            throw new Error(`Test application exited:\n${logs()}`);
        let response: Response | undefined;
        try {
            response = await fetch(url);
        } catch {
            // The isolated server may still be starting.
        }
        if (response?.ok) return;
        if (response && response.status >= 500) {
            throw new Error(
                `Test application returned ${response.status}:\n${logs()}`,
            );
        }
        await new Promise((resolveWait) => setTimeout(resolveWait, 250));
    }
    throw new Error(`Test application did not become ready:\n${logs()}`);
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
    const locator = page
        .getByRole(role, { name, exact: true })
        .filter({ visible: true });
    await locator.waitFor({ state: 'visible', timeout: 20_000 });
    return locator;
}

async function isFocused(locator: Locator) {
    return locator.evaluate((element) => element === document.activeElement);
}

async function waitForFocus(page: Page, locator: Locator) {
    const element = await locator.elementHandle();
    assert.ok(element);
    await page.waitForFunction(
        (focusedElement) => document.activeElement === focusedElement,
        element,
    );
}

async function closeActiveDialog(page: Page) {
    const dialog = page.getByRole('dialog').last();
    if (await dialog.isVisible()) {
        const closing = await dialog
            .waitFor({ state: 'hidden', timeout: 500 })
            .then(() => true)
            .catch(() => false);
        if (!closing) {
            await dialog.getByRole('button', { name: 'Close' }).click();
            await dialog.waitFor({ state: 'hidden' });
        }
    }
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
            await activeDialog.getByRole('button', { name: 'Close' }).click();
            await activeDialog.waitFor({ state: 'hidden' });
        }
    }
    await page
        .getByRole('button', {
            name: new RegExp(`^(Manage|Edit) ${list}$`, 'u'),
        })
        .click();
    await activeDialog.waitFor({ state: 'visible' });
    return activeDialog;
}

async function openNamedCreation(page: Page): Promise<Locator> {
    const dialog = page.getByRole('dialog', {
        name: 'Create named edition',
    });
    if (!(await dialog.isVisible())) {
        await closeActiveDialog(page);
        await page
            .getByRole('button', { name: 'Create named edition' })
            .click();
    }
    await dialog.waitFor({ state: 'visible' });
    return dialog;
}

async function openNamedEditor(page: Page, name: string): Promise<Locator> {
    const dialog = page.getByRole('dialog', {
        name: `Edit ${name} edition`,
    });
    if (!(await dialog.isVisible())) {
        await closeActiveDialog(page);
        await page
            .getByRole('region', { name: `${name} edition` })
            .getByRole('button', { name: 'Edit edition' })
            .click();
    }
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
        const project = join(directory, 'app');
        let child: ChildProcess | undefined;
        let browser: Browser | undefined;
        let logs = '';
        try {
            await cp(join(root, 'src'), join(project, 'src'), {
                recursive: true,
            });
            await cp(join(root, 'public'), join(project, 'public'), {
                recursive: true,
            });
            for (const name of [
                'package.json',
                'package-lock.json',
                'next.config.ts',
                'postcss.config.mjs',
                'tsconfig.json',
            ]) {
                await cp(join(root, name), join(project, name));
            }
            await symlink(
                join(root, 'node_modules'),
                join(project, 'node_modules'),
                'junction',
            );
            const fontMock = join(directory, 'font-mock.cjs');
            await writeFile(
                fontMock,
                `module.exports = new Proxy({}, { get: () => "@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); font-weight: 100 900; }" });`,
            );
            const port = await freePort();
            const base = `http://127.0.0.1:${port}`;
            child = spawn(
                process.execPath,
                [join(root, 'scripts', 'browser-test-server.mjs')],
                {
                    cwd: project,
                    env: {
                        ...process.env,
                        PORT: String(port),
                        DISCFOLIO_CONFIG_DIR: join(directory, 'config'),
                        NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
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
            await waitForApp(base, child, () => logs);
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
                    json: { album: null, userFormats: [], editions: [] },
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
                                          formats: wishlist ? [] : ['vinyl'],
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
                assert.equal(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <=
                            window.innerWidth,
                    ),
                    true,
                );
            }
            const contrast = await navigation
                .getByRole('link', { name: 'Wishlist' })
                .evaluate((link) => {
                    const luminance = (color: string) => {
                        const channels = color
                            .match(/\d+/gu)!
                            .slice(0, 3)
                            .map(Number);
                        return channels.reduce((sum, channel, index) => {
                            const value = channel / 255;
                            const linear =
                                value <= 0.04045
                                    ? value / 12.92
                                    : ((value + 0.055) / 1.055) ** 2.4;
                            return (
                                sum + linear * [0.2126, 0.7152, 0.0722][index]!
                            );
                        }, 0);
                    };
                    const style = getComputedStyle(link);
                    const text = luminance(style.color);
                    const background = luminance(style.backgroundColor);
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
            assert.equal(
                await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth <=
                        window.innerWidth,
                ),
                true,
            );
            await page.evaluate(() => {
                document.body.style.zoom = '';
            });
            for (const [path, list] of [
                ['', 'Library'],
                ['/wishlist', 'Wishlist'],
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
                await navigation
                    .getByRole('link', { name: list })
                    .getByText('…', { exact: true })
                    .waitFor();
                await page
                    .getByRole('status')
                    .getByText(`Loading ${list}...`)
                    .waitFor();
                await pendingLoad;
                state = 'data';
                releaseLoad();
                const cards = page
                    .getByRole('list', { name: `${list} albums` })
                    .getByRole('listitem');
                await cards.nth(2).waitFor();
                assert.equal(await cards.count(), 3);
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
                    /Another album.*Radiohead.*2000.*Standard · CD/su,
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
                    const first = await cards.nth(0).boundingBox();
                    const second = await cards.nth(1).boundingBox();
                    assert.ok(first && second);
                    assert.equal(first.y, second.y);
                    assert.ok(second.x > first.x);
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
                }
                await page.evaluate(() => {
                    document.body.style.zoom = '2';
                });
                assert.equal(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <=
                            window.innerWidth,
                    ),
                    true,
                );
                await page.evaluate(() => {
                    document.body.style.zoom = '';
                });
                const albumLink = cards
                    .nth(1)
                    .getByRole('link', { name: /Kid A/u });
                await cards.nth(1).locator('.album-art').click();
                await page.waitForURL(`**/albums/${id(1)}`);
                await visible(page, 'heading', 'Kid A');
                await page
                    .getByText('In your Library: CD', { exact: true })
                    .waitFor();
                await page
                    .getByRole('button', { name: 'Edit Library' })
                    .click();
                const owned = page.getByRole('dialog', {
                    name: 'Edit Library',
                });
                await owned.waitFor();
                const ownedCd = owned.getByLabel('CD', { exact: true });
                assert.equal(
                    await owned
                        .getByLabel('Vinyl/LP', { exact: true })
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                await ownedCd.uncheck();
                await page
                    .getByText('In your Library: CD', { exact: true })
                    .waitFor({ state: 'attached' });
                page.once('dialog', (dialog) => dialog.dismiss());
                await page.keyboard.press('Escape');
                assert.equal(await owned.isVisible(), true);
                page.once('dialog', (dialog) => dialog.accept());
                await page.keyboard.press('Escape');
                await owned.waitFor({ state: 'hidden' });
                assert.equal(
                    await page
                        .getByRole('button', { name: 'Edit Library' })
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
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
                await page.waitForURL(`**/artists/${id(90)}`);
                await page.goto(`${base}${path}`);
                await cards.nth(1).waitFor();
                await albumLink.focus();
                await page.keyboard.press('Enter');
                await page.waitForURL(`**/albums/${id(1)}`);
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
                state = 'empty';
                await page.getByRole('button', { name: 'Retry' }).click();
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
                await page.getByRole('link', { name: 'Search albums' }).click();
                await page.waitForURL('**/search');
            }
            state = 'data';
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
            assert.equal(await firstArtwork.getByText('No artwork').count(), 0);
            await page.unroute('**/api/albums/*/artwork?*');
            await page.route('**/api/albums/*/artwork?*', (route) =>
                route.fulfill({ status: 404 }),
            );
            await page.reload();
            await firstArtwork.getByText('No artwork').waitFor();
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
            await page.route(`**/api/albums/${id(10)}`, (route) =>
                route.fulfill({ json: fixture }),
            );
            await page.route(`**/api/albums/${id(10)}/editions`, (route) =>
                route.fulfill({
                    json: { album: null, userFormats: [], editions: [] },
                }),
            );
            await page.route(`**/api/library/${id(10)}`, async (route) => {
                if (route.request().method() === 'PUT') {
                    if (failSave)
                        return route.fulfill({
                            status: 500,
                            json: { error: 'Storage failed.' },
                        });
                    await saveGate;
                    library = route.request().postDataJSON().formats;
                }
                return route.fulfill({
                    json: library ? { ...fixture, formats: library } : null,
                });
            });
            await page.route(`**/api/wishlist/${id(10)}`, (route) => {
                if (route.request().method() === 'PUT') {
                    if (wishSaveMode === 'error')
                        return route.fulfill({
                            status: 500,
                            json: { error: 'Wishlist unavailable.' },
                        });
                    if (wishSaveMode === 'null')
                        return route.fulfill({ json: null });
                    wishlist = route.request().postDataJSON().formats;
                }
                return route.fulfill({
                    json: wishlist ? { ...fixture, formats: wishlist } : null,
                });
            });
            await page.goto(`${base}/albums/${id(10)}`);
            await visible(page, 'heading', 'Another album');
            const libraryTrigger = page.getByRole('button', {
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
                .getByRole('dialog', { name: 'Add to Library' })
                .waitFor();
            const libraryDialog = page.getByRole('dialog');
            for (const width of [320, 768, 1280]) {
                await page.setViewportSize({ width, height: 900 });
                assert.equal(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <=
                            window.innerWidth,
                    ),
                    true,
                );
                const bounds = await libraryDialog.boundingBox();
                assert.ok(
                    bounds && bounds.x >= 0 && bounds.x + bounds.width <= width,
                );
            }
            await page.setViewportSize({ width: 320, height: 844 });
            await page.evaluate(() => {
                document.body.style.zoom = '2';
            });
            assert.equal(
                await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth <=
                        window.innerWidth,
                ),
                true,
            );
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
                .getByRole('button', { name: 'Add to Library' })
                .click();
            await libraryDialog
                .getByRole('alert')
                .getByText('Choose at least one owned format.')
                .waitFor();
            assert.equal(
                await libraryDialog
                    .getByRole('group')
                    .getAttribute('aria-describedby'),
                'library-error',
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
                .getByRole('button', { name: 'Add to Library' })
                .click();
            await libraryDialog
                .getByRole('alert')
                .getByText('Storage failed.')
                .waitFor();
            failSave = false;
            await libraryDialog
                .getByRole('button', { name: 'Add to Library' })
                .click();
            await libraryDialog
                .getByRole('status')
                .getByText('Saving Library...')
                .waitFor();
            await libraryDialog.getByRole('button', { name: 'Close' }).focus();
            assert.equal(
                await libraryDialog
                    .getByRole('button', { name: 'Close' })
                    .evaluate((element) => element === document.activeElement),
                true,
            );
            await page.keyboard.press('Escape');
            assert.equal(await libraryDialog.isVisible(), true);
            releaseSave();
            await libraryDialog.getByText('Library updated.').waitFor();
            const close = libraryDialog.getByRole('button', { name: 'Close' });
            await close.click({ trial: true });
            await close.focus();
            await page.keyboard.press('Tab');
            await page.waitForFunction(
                () =>
                    document.activeElement?.closest('[role="dialog"]') !==
                        null &&
                    document.activeElement?.getAttribute('type') === 'checkbox',
            );
            await close.click();
            await page
                .getByText('In your Library: CD', { exact: true })
                .waitFor();
            await page.waitForFunction(
                () =>
                    document.activeElement?.textContent?.trim() ===
                    'Edit Library',
            );

            await openStandard(page, 'Wishlist');
            await page
                .getByRole('dialog', { name: 'Add to Wishlist' })
                .waitFor();
            const wishlistDialog = page.getByRole('dialog');
            await wishlistDialog
                .getByRole('button', { name: 'Add to Wishlist' })
                .click();
            await wishlistDialog
                .getByRole('alert')
                .getByText('Wishlist unavailable.')
                .waitFor();
            assert.equal(
                await wishlistDialog
                    .getByLabel('Digital')
                    .getAttribute('aria-describedby'),
                'wishlist-error',
            );
            wishSaveMode = 'null';
            await wishlistDialog
                .getByRole('button', { name: 'Add to Wishlist' })
                .click();
            await wishlistDialog
                .getByRole('alert')
                .getByText('Wishlist did not save the entry. Please retry.')
                .waitFor();
            wishSaveMode = 'ok';
            await wishlistDialog
                .getByRole('button', { name: 'Add to Wishlist' })
                .click();
            await wishlistDialog.getByText('Wishlist updated.').waitFor();
            await wishlistDialog.getByRole('button', { name: 'Close' }).click();
            await wishlistDialog.waitFor({ state: 'hidden' });
            await page
                .getByText('In your Wishlist: Any format', { exact: true })
                .waitFor();
            await page
                .getByText('In your Library: CD', { exact: true })
                .waitFor();
            await openStandard(page, 'Wishlist');
            const editingWish = page.getByRole('dialog', {
                name: 'Edit Wishlist',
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
        : /Kid A.*Radiohead.*2000.*Standard · Vinyl\/LP.*Deluxe · Digital/su;
}

test(
    'album search works in the application with isolated catalog services',
    { timeout: 360_000, only: evidenceOnly },
    async (t) => {
        if (evidenceOnly) t.runOnly(true);
        const directory = await mkdtemp(join(tmpdir(), 'discfolio-browser-'));
        const project = join(directory, 'app');
        const config = join(directory, 'config');
        let browser: Browser | undefined;
        let child: ChildProcess | undefined;
        let logs = '';
        let failures = 0;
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
        let mediaMode: 'normal' | 'missing' | 'blank' | 'unsupported' =
            'normal';
        const artworkRequests: string[] = [];
        let releaseRequests = 0;
        let generation = 0;
        const requests: {
            at: number;
            query: string;
            offset: string;
            agent: string | undefined;
            generation: number;
        }[] = [];
        const catalog = createServer((request, response) => {
            const url = new URL(request.url ?? '/', 'http://localhost');
            if (url.pathname.startsWith('/artwork/')) {
                artworkRequests.push(url.pathname);
                if (
                    artworkOffline ||
                    (url.pathname.includes('/release/') &&
                        !releaseArtworkAvailable)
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
                    query: url.searchParams.get('query') ?? '',
                    offset: url.searchParams.get('offset') ?? '',
                    agent: request.headers['user-agent'],
                    generation,
                });
            }
            if (failures > 0) {
                failures -= 1;
                response.writeHead(failureStatus).end('{}');
                return;
            }
            if (url.pathname.endsWith('/release')) {
                if (url.searchParams.has('release-group')) {
                    response.end(
                        JSON.stringify({
                            'release-count': 1,
                            releases: [{ status: 'Official' }],
                        }),
                    );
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
                const albumId = (url.searchParams.get('query') ?? '').replace(
                    'rgid:',
                    '',
                );
                const secondPage =
                    twoReleasePages &&
                    Number(url.searchParams.get('offset')) > 0;
                const releaseId = `00000000-${secondPage ? '0001' : '0000'}-4000-8000-${albumId.slice(-12)}`;
                response.end(
                    JSON.stringify({
                        count: failLaterReleasePage || twoReleasePages ? 2 : 1,
                        releases: [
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
                                ...(mediaMode === 'missing' && !secondPage
                                    ? {}
                                    : {
                                          media: [
                                              {
                                                  format:
                                                      mediaMode === 'blank'
                                                          ? ' '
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
            await cp(join(root, 'src'), join(project, 'src'), {
                recursive: true,
            });
            await cp(join(root, 'public'), join(project, 'public'), {
                recursive: true,
            });
            for (const name of [
                'package.json',
                'package-lock.json',
                'next.config.ts',
                'postcss.config.mjs',
                'tsconfig.json',
            ]) {
                await cp(join(root, name), join(project, name));
            }
            await symlink(
                join(root, 'node_modules'),
                join(project, 'node_modules'),
                'junction',
            );
            const fontMock = join(directory, 'font-mock.cjs');
            await writeFile(
                fontMock,
                `module.exports = new Proxy({}, { get: () => "@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); font-weight: 100 900; }" });`,
            );
            const port = await freePort();
            const base = `http://127.0.0.1:${port}`;
            const orm = await MikroORM.init({
                ...createDatabaseConfig(config),
                migrations: {
                    snapshot: false,
                    migrationsList: [
                        {
                            name: '001-create-library',
                            class: Migration001CreateLibrary,
                        },
                        {
                            name: '002-create-wishlist',
                            class: Migration002CreateWishlist,
                        },
                        {
                            name: '003-create-named-editions',
                            class: Migration003CreateNamedEditions,
                        },
                        {
                            name: '004-add-format-evidence',
                            class: Migration004AddFormatEvidence,
                        },
                        {
                            name: '005-catalog-releases',
                            class: Migration005CatalogReleases,
                        },
                        {
                            name: '006-cache-artwork',
                            class: Migration006CacheArtwork,
                        },
                        {
                            name: '007-save-album-eligibility',
                            class: Migration007SaveAlbumEligibility,
                        },
                        {
                            name: '008-bind-refresh-progress',
                            class: Migration008BindRefreshProgress,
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
                        cwd: project,
                        env: {
                            ...process.env,
                            PORT: String(port),
                            DISCFOLIO_CONFIG_DIR: config,
                            DISCFOLIO_MUSICBRAINZ_URL: `http://127.0.0.1:${catalogPort}/ws/2/`,
                            DISCFOLIO_ARTWORK_URL: `http://127.0.0.1:${catalogPort}/artwork/`,
                            NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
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
            await waitForApp(base, child, () => logs);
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
                    if (url.pathname.includes(id(2)))
                        await route.fulfill({ status: 404 });
                    else
                        await route.fulfill({
                            status: 200,
                            contentType: 'image/png',
                            body: pixel,
                        });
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
                    await visible(page, 'heading', 'Search albums');
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    await page.setViewportSize({ width: 768, height: 1024 });
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
                    await page.setViewportSize({ width: 1280, height: 900 });
                },
            );

            await t.test(
                'combined search, eligibility, artwork, paging and detail navigation',
                async () => {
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
                        'rgb(232, 201, 134)',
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
                    const submittedAt = Date.now();
                    const submitted = page.waitForRequest((request) =>
                        request.url().includes('/api/albums/search?'),
                    );
                    await input.press('Enter');
                    await submitted;
                    assert.ok(Date.now() - submittedAt < 1000);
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
                        requests.at(-1)?.query ?? '',
                        /artist:radio\*.*releasegroup:kid\*/u,
                    );
                    assert.match(
                        requests.at(-1)?.agent ?? '',
                        /Discfolio\/0\.1\.0/u,
                    );
                    const requestCount = requests.length;
                    await page.waitForTimeout(1200);
                    assert.equal(requests.length, requestCount);
                    await page
                        .getByText('No artwork', { exact: true })
                        .first()
                        .waitFor();
                    await page.waitForFunction((albumId) => {
                        const image = document.querySelector<HTMLImageElement>(
                            `img[src*="${albumId}"]`,
                        );
                        return image?.complete && image.naturalWidth > 0;
                    }, id(1));
                    failures = 1;
                    failureStatus = 500;
                    await (await visible(page, 'button', 'Load more')).click();
                    await page
                        .getByText(/MusicBrainz returned HTTP 500/)
                        .waitFor();
                    assert.equal(
                        await page
                            .getByText('Live album', { exact: true })
                            .count(),
                        1,
                    );
                    await (await visible(page, 'button', 'Retry')).click();
                    await page
                        .getByText('Another album', { exact: true })
                        .waitFor();
                    assert.equal(requests.at(-1)?.offset, '9');
                    await page
                        .getByRole('list', { name: 'Album results' })
                        .getByRole('listitem')
                        .first()
                        .locator('.album-art')
                        .click();
                    await visible(page, 'heading', 'Kid A');
                    assert.match(
                        page.url(),
                        new RegExp(`/albums/${id(1)}$`, 'u'),
                    );
                    await (
                        await visible(page, 'link', 'Back to search')
                    ).click();
                    await visible(page, 'heading', 'Search albums');
                },
            );

            await t.test(
                'typing debounce, reversed words, and advanced fields',
                async () => {
                    await page.waitForTimeout(1200);
                    const before = requests.length;
                    const input = page.getByLabel('Artist or album');
                    await input.fill('kid radio');
                    await page.waitForTimeout(700);
                    assert.equal(requests.length, before);
                    await page
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 10_000 });
                    assert.match(
                        requests.at(-1)?.query ?? '',
                        /artist:kid\*.*releasegroup:radio\*/u,
                    );
                    await (
                        await visible(page, 'button', 'Advanced search')
                    ).click();
                    await page
                        .getByLabel('Artist', { exact: true })
                        .fill('radio');
                    await page.getByLabel('Album', { exact: true }).fill('kid');
                    await page
                        .getByLabel('Album', { exact: true })
                        .press('Enter');
                    await page
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 10_000 });
                    assert.match(
                        requests.at(-1)?.query ?? '',
                        /artist:radio\*.*releasegroup:kid\*/u,
                    );
                },
            );

            await t.test(
                'stale responses cannot overwrite a newer query',
                async () => {
                    await (
                        await visible(page, 'button', 'Use simple search')
                    ).click();
                    await page.evaluate(() => {
                        const original = window.fetch.bind(window);
                        window.fetch = (input, init) => {
                            if (
                                typeof input === 'string' &&
                                input.includes('q=older')
                            ) {
                                return new Promise((resolveResponse) =>
                                    setTimeout(
                                        () =>
                                            resolveResponse(
                                                new Response(
                                                    JSON.stringify({
                                                        albums: [
                                                            {
                                                                id: '00000000-0000-0000-0000-000000000099',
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
                                        4000,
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
                        .getByText('Searching MusicBrainz...', { exact: true })
                        .waitFor();
                    await input.fill('radio kid');
                    await input.press('Enter');
                    await page
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 10_000 });
                    await page.waitForTimeout(4500);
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
                    failures = 1;
                    failureStatus = 500;
                    const input = page.getByLabel('Artist or album');
                    await input.fill('fault');
                    await input.press('Enter');
                    await page
                        .getByText(/MusicBrainz returned HTTP 500/)
                        .waitFor({ timeout: 10_000 });
                    await (await visible(page, 'button', 'Retry')).click();
                    await page
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 10_000 });

                    failures = 3;
                    failureStatus = 503;
                    await input.fill('throttle');
                    await input.press('Enter');
                    await page
                        .getByText(/MusicBrainz is busy or rate-limiting/)
                        .waitFor({ timeout: 15_000 });
                    await (await visible(page, 'button', 'Retry')).click();
                    await page
                        .getByText('Live album', { exact: true })
                        .waitFor({ timeout: 10_000 });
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
                    await page.setViewportSize({ width: 390, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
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
                    await page.route('**/api/library/**', async (route) => {
                        if (route.request().method() === 'PUT') {
                            await route.fulfill({
                                status: 500,
                                contentType: 'application/json',
                                body: JSON.stringify({
                                    error: 'Storage failed.',
                                }),
                            });
                        } else await route.continue();
                    });
                    await (
                        await visible(page, 'button', 'Add to Library')
                    ).click();
                    await page
                        .getByRole('alert')
                        .getByText('Storage failed.')
                        .waitFor();
                    await waitForNavigationCount(page, 'library', '0 albums');
                    await page.unroute('**/api/library/**');
                    await (
                        await visible(page, 'button', 'Add to Library')
                    ).click();
                    await page.getByText('Library updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page
                        .getByRole('link', {
                            name: 'Library',
                            description: '1 album',
                        })
                        .waitFor();
                    await page.goto(base);
                    await page
                        .getByRole('link', { name: /Kid A.*Vinyl\/LP, CD/u })
                        .waitFor();

                    await stopApp(child!, () => logs);
                    child = startApp();
                    attachLogs(child);
                    await waitForApp(base, child, () => logs);
                    failures = 50;
                    failureStatus = 500;
                    const catalogCount = requests.length;
                    await page.goto(base);
                    await page
                        .getByRole('link', { name: /Kid A.*Vinyl\/LP, CD/u })
                        .click();
                    await visible(page, 'heading', 'Kid A');
                    assert.equal(requests.length, catalogCount);
                    await openStandard(page, 'Library');
                    await owned.getByLabel('Vinyl/LP').uncheck();
                    await owned.getByLabel('Digital').check();
                    await (
                        await visible(page, 'button', 'Save changes')
                    ).click();
                    await page.getByText('Library updated.').waitFor();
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
                    await owned.getByLabel('CD', { exact: true }).uncheck();
                    await owned.getByLabel('Digital').uncheck();
                    page.once('dialog', async (dialog) => {
                        assert.match(
                            dialog.message(),
                            /metadata and corrections will be deleted/u,
                        );
                        await dialog.dismiss();
                    });
                    await (
                        await visible(page, 'button', 'Save changes')
                    ).click();
                    await page.reload();
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await owned.getByLabel('CD', { exact: true }).uncheck();
                    await owned.getByLabel('Digital').uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await (
                        await visible(page, 'button', 'Save changes')
                    ).click();
                    await page
                        .getByText('Album removed from Library.')
                        .waitFor();
                    await page.goto(base);
                    await visible(page, 'heading', 'Your library is empty');
                    await page
                        .getByRole('link', {
                            name: 'Library',
                            description: '0 albums',
                        })
                        .waitFor();
                    assert.equal(requests.length, catalogCount);
                    failures = 0;
                },
            );
            await t.test(
                'Wishlist persists and stays independent of Library while offline',
                async () => {
                    await page.goto(`${base}/albums/${id(1)}`);
                    await visible(page, 'heading', 'Kid A');
                    const owned = page.locator('form').filter({
                        has: page.getByText(
                            'Digital means owned or downloaded music, not streaming access alone.',
                        ),
                    });
                    const wish = page.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    await openStandard(page, 'Wishlist');
                    await page.setViewportSize({ width: 390, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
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
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page
                        .getByRole('link', {
                            name: 'Wishlist',
                            description: '1 album',
                        })
                        .waitFor();
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).check();
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await owned.getByText('Library updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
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
                        .getByRole('button', { name: 'Save Wishlist changes' })
                        .click();
                    await page.goto(`${base}/albums/${id(10)}`);
                    await visible(page, 'heading', 'Another album');
                    await openStandard(page, 'Wishlist');
                    await page
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await page.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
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
                    await waitForApp(base, child, () => logs);
                    failures = 50;
                    const catalogCount = requests.length;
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
                        .getByRole('button', { name: 'Save Wishlist changes' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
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

                    let unexpectedDialog = false;
                    const onDialog = async (
                        dialog: import('playwright').Dialog,
                    ) => {
                        unexpectedDialog = true;
                        await dialog.dismiss();
                    };
                    page.on('dialog', onDialog);
                    await owned.getByLabel('CD', { exact: true }).uncheck();
                    await owned
                        .getByRole('button', { name: 'Save changes' })
                        .click();
                    await owned
                        .getByText('Album removed from Library.')
                        .waitFor();
                    await owned.getByLabel('CD', { exact: true }).check();
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await owned.getByText('Library updated.').waitFor();
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await wish
                        .getByText('Album removed from Wishlist.')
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
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).uncheck();
                    await owned
                        .getByRole('button', { name: 'Save changes' })
                        .click();
                    await owned
                        .getByText('Album removed from Library.')
                        .waitFor();
                    page.off('dialog', onDialog);
                    assert.equal(unexpectedDialog, false);

                    await openStandard(page, 'Wishlist');
                    page.once('dialog', async (dialog) => {
                        assert.match(
                            dialog.message(),
                            /metadata and corrections will be deleted/u,
                        );
                        await dialog.dismiss();
                    });
                    await wish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await page.reload();
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .waitFor();
                    page.once('dialog', (dialog) => dialog.accept());
                    await wish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await wish
                        .getByText('Album removed from Wishlist.')
                        .waitFor();
                    await page.goto(`${base}/wishlist`);
                    assert.equal(
                        await page
                            .getByRole('link', { name: /Kid A/u })
                            .count(),
                        0,
                    );
                    assert.equal(requests.length, catalogCount);
                    failures = 0;
                },
            );
            await t.test(
                'marking a wishlisted standard edition owned can remove its wish',
                async () => {
                    await page.goto(`${base}/albums/${id(9)}`);
                    await visible(page, 'heading', 'Unofficial album');
                    const owned = page.locator('form').filter({
                        has: page.getByText(
                            'Digital means owned or downloaded music, not streaming access alone.',
                        ),
                    });
                    const wish = page.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    await openStandard(page, 'Library');
                    assert.equal(
                        await owned.getByLabel('Remove from Wishlist').count(),
                        0,
                    );
                    await openStandard(page, 'Wishlist');
                    await wish.getByLabel('Digital').check();
                    await wish
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).check();
                    const removeWish = owned.getByLabel('Remove from Wishlist');
                    assert.equal(await removeWish.isChecked(), false);
                    for (const width of [390, 768, 1280]) {
                        await page.setViewportSize({ width, height: 900 });
                        assert.equal(await removeWish.isVisible(), true);
                        assert.equal(
                            await page.evaluate(
                                () =>
                                    document.documentElement.scrollWidth <=
                                    window.innerWidth,
                            ),
                            true,
                        );
                    }
                    await page.setViewportSize({ width: 390, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .focus();
                    await page.keyboard.press('Shift+Tab');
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
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await owned.getByText('Library updated.').waitFor();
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
                    await owned.getByLabel('CD', { exact: true }).uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await owned
                        .getByRole('button', { name: 'Save changes' })
                        .click();
                    await owned
                        .getByText('Album removed from Library.')
                        .waitFor();
                },
            );
            await t.test(
                'named edition wish removal is optional and edition-specific',
                async () => {
                    await page.goto(`${base}/albums/${id(9)}`);
                    await visible(page, 'heading', 'Unofficial album');
                    const standardWish = page.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    await openStandard(page, 'Wishlist');
                    await standardWish.getByLabel('Digital').check();
                    await standardWish
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await standardWish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page
                        .getByRole('link', {
                            name: 'Wishlist',
                            description: '2 albums',
                        })
                        .waitFor();
                    const create = await openNamedCreation(page);
                    await create.getByLabel('Save to').selectOption('wishlist');
                    for (const name of ['Deluxe', 'Live']) {
                        await create.getByLabel('Edition name').fill(name);
                        await create.getByLabel('CD', { exact: true }).check();
                        await create
                            .getByRole('button', { name: 'Create edition' })
                            .click();
                        await create
                            .getByRole('status')
                            .getByText('Edition created.')
                            .waitFor();
                    }
                    await create.getByRole('button', { name: 'Close' }).click();
                    await page
                        .getByRole('link', {
                            name: 'Wishlist',
                            description: '2 albums',
                        })
                        .waitFor();
                    const deluxe = await openNamedEditor(page, 'Deluxe');
                    const deluxeOwned = deluxe.getByRole('group', {
                        name: 'Owned formats',
                    });
                    const live = await openNamedEditor(page, 'Live');
                    const liveOwned = live.getByRole('group', {
                        name: 'Owned formats',
                    });
                    await openNamedEditor(page, 'Deluxe');
                    await deluxeOwned.getByLabel('Vinyl/LP').check();
                    await deluxeOwned
                        .getByLabel('Remove from Wishlist')
                        .waitFor({ timeout: 5000 });
                    await deluxeOwned
                        .getByLabel('Remove from Wishlist')
                        .check();
                    await deluxeOwned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await deluxe.getByText('Library updated.').waitFor();
                    await waitForNavigationCount(page, 'library', '1 album');
                    await openNamedEditor(page, 'Live');
                    await liveOwned.getByLabel('Digital').check();
                    assert.equal(
                        await liveOwned
                            .getByLabel('Remove from Wishlist')
                            .isChecked(),
                        false,
                    );
                    await liveOwned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await live.getByText('Library updated.').waitFor();
                    await waitForNavigationCount(page, 'library', '1 album');
                    await page.reload();
                    await visible(page, 'heading', 'Unofficial album');
                    await openNamedEditor(page, 'Deluxe');
                    await deluxe
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .waitFor();
                    await openNamedEditor(page, 'Live');
                    assert.equal(
                        await live
                            .getByRole('group', { name: 'Desired formats' })
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await standardWish.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await standardWish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await standardWish
                        .getByText('Album removed from Wishlist.')
                        .waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await openNamedEditor(page, 'Deluxe');
                    await deluxeOwned
                        .getByRole('button', { name: 'Remove from Library' })
                        .click();
                    await deluxe
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await openNamedEditor(page, 'Live');
                    await live
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await live
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await waitForNavigationCount(page, 'wishlist', '1 album');
                    page.once('dialog', (dialog) => dialog.accept());
                    await liveOwned
                        .getByRole('button', { name: 'Remove from Library' })
                        .click();
                    await live.waitFor({ state: 'hidden' });
                },
            );
            await t.test(
                'ownership and wishlist removal failures preserve wishes and report partial saves',
                async () => {
                    await page.goto(`${base}/albums/${id(9)}`);
                    await visible(page, 'heading', 'Unofficial album');
                    const standard = await openStandard(page, 'Wishlist');
                    const owned = standard.locator('form').filter({
                        has: page.getByText(
                            'Digital means owned or downloaded music, not streaming access alone.',
                        ),
                    });
                    const wish = standard.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    await wish.getByLabel('Digital').check();
                    await wish
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page
                        .getByRole('link', {
                            name: 'Wishlist',
                            description: '2 albums',
                        })
                        .waitFor();
                    const create = await openNamedCreation(page);
                    await create.getByLabel('Save to').selectOption('wishlist');
                    await create.getByLabel('Edition name').fill('Deluxe');
                    await create.getByLabel('CD', { exact: true }).check();
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    const deluxe = await openNamedEditor(page, 'Deluxe');
                    const deluxeOwned = deluxe.getByRole('group', {
                        name: 'Owned formats',
                    });
                    const deluxeWish = deluxe.getByRole('group', {
                        name: 'Desired formats',
                    });

                    let failSave = true;
                    let failRemoval = true;
                    let loseRemovalResponse = false;
                    let removals = 0;
                    await page.route(
                        `**/api/library/${id(9)}`,
                        async (route) => {
                            if (route.request().method() === 'PUT' && failSave)
                                await route.fulfill({
                                    status: 500,
                                    json: { error: 'Ownership unavailable.' },
                                });
                            else await route.continue();
                        },
                    );
                    await page.route(
                        `**/api/wishlist/${id(9)}`,
                        async (route) => {
                            if (
                                route.request().method() === 'PUT' &&
                                route.request().postDataJSON().action ===
                                    'remove'
                            ) {
                                removals += 1;
                                if (failRemoval) {
                                    await route.fulfill({
                                        status: 500,
                                        json: {
                                            error: 'Wishlist unavailable.',
                                        },
                                    });
                                    return;
                                }
                                if (loseRemovalResponse) {
                                    await route.fetch();
                                    await route.abort();
                                    return;
                                }
                            }
                            await route.continue();
                        },
                    );
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).check();
                    await owned.getByLabel('Remove from Wishlist').check();
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await owned
                        .getByRole('alert')
                        .getByText('Ownership unavailable.')
                        .waitFor();
                    await waitForNavigationCount(page, 'library', '0 albums');
                    await waitForNavigationCount(page, 'wishlist', '2 albums');
                    assert.equal(removals, 0);
                    await page
                        .getByText('In your Wishlist: Digital')
                        .waitFor({ state: 'attached' });
                    failSave = false;
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await owned
                        .getByRole('alert')
                        .getByText(
                            /Library updated, but Wishlist removal failed.*Wishlist unavailable/u,
                        )
                        .waitFor();
                    await waitForNavigationCount(page, 'library', '1 album');
                    await waitForNavigationCount(page, 'wishlist', '2 albums');
                    assert.equal(removals, 1);
                    await page.reload();
                    await visible(page, 'heading', 'Unofficial album');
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
                    failRemoval = false;
                    loseRemovalResponse = true;
                    await owned.getByLabel('Remove from Wishlist').check();
                    await owned
                        .getByRole('button', { name: 'Save changes' })
                        .click();
                    await owned
                        .getByText('Library updated.')
                        .waitFor({ timeout: 5000 });
                    await page
                        .getByText('Not in your Wishlist')
                        .waitFor({ state: 'attached' });
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page.unroute(`**/api/library/${id(9)}`);
                    await page.unroute(`**/api/wishlist/${id(9)}`);

                    failSave = true;
                    failRemoval = true;
                    loseRemovalResponse = false;
                    removals = 0;
                    await page.route(
                        `**/api/albums/${id(9)}/editions`,
                        async (route) => {
                            if (route.request().method() === 'POST') {
                                const change = route.request().postDataJSON();
                                if (
                                    change.action === 'save' &&
                                    change.list === 'library' &&
                                    failSave
                                ) {
                                    await route.fulfill({
                                        status: 500,
                                        json: {
                                            error: 'Ownership unavailable.',
                                        },
                                    });
                                    return;
                                }
                                if (
                                    change.action === 'remove' &&
                                    change.list === 'wishlist'
                                ) {
                                    removals += 1;
                                    if (failRemoval) {
                                        await route.fulfill({
                                            status: 500,
                                            json: {
                                                error: 'Wishlist unavailable.',
                                            },
                                        });
                                        return;
                                    }
                                    if (loseRemovalResponse) {
                                        await route.fetch();
                                        await route.abort();
                                        return;
                                    }
                                }
                            }
                            await route.continue();
                        },
                    );
                    await openNamedEditor(page, 'Deluxe');
                    await deluxeOwned.getByLabel('Vinyl/LP').check();
                    await deluxeOwned
                        .getByLabel('Remove from Wishlist')
                        .check();
                    await deluxeOwned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await deluxe
                        .getByRole('alert')
                        .getByText('Ownership unavailable.')
                        .waitFor();
                    assert.equal(removals, 0);
                    assert.equal(
                        await deluxeWish
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    failSave = false;
                    await deluxeOwned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await deluxe
                        .getByRole('alert')
                        .getByText(
                            /Library updated, but Wishlist removal failed.*Wishlist unavailable/u,
                        )
                        .waitFor();
                    assert.equal(removals, 1);
                    await page.reload();
                    await openNamedEditor(page, 'Deluxe');
                    await deluxe.waitFor();
                    assert.equal(
                        await deluxeOwned.getByLabel('Vinyl/LP').isChecked(),
                        true,
                    );
                    assert.equal(
                        await deluxeWish
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    failRemoval = false;
                    loseRemovalResponse = true;
                    await deluxeOwned
                        .getByLabel('Remove from Wishlist')
                        .check();
                    await deluxeOwned
                        .getByRole('button', { name: 'Save Library changes' })
                        .click();
                    await deluxe
                        .getByText(/Library updated.*removed from Wishlist/u)
                        .waitFor({ timeout: 5000 });
                    await page.unroute(`**/api/albums/${id(9)}/editions`);
                    await deluxeOwned
                        .getByRole('button', { name: 'Remove from Library' })
                        .click();
                    await deluxe
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await owned
                        .getByRole('button', { name: 'Save changes' })
                        .click();
                    await owned
                        .getByText('Album removed from Library.')
                        .waitFor();
                },
            );
            await t.test(
                'unknown wishlist state requires reload after a failed removal check',
                async () => {
                    await page.goto(`${base}/albums/${id(9)}`);
                    await visible(page, 'heading', 'Unofficial album');
                    const standard = await openStandard(page, 'Wishlist');
                    const owned = standard.locator('form').filter({
                        has: page.getByText(
                            'Digital means owned or downloaded music, not streaming access alone.',
                        ),
                    });
                    const wish = standard.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    await wish
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    const create = await openNamedCreation(page);
                    await create.getByLabel('Save to').selectOption('wishlist');
                    await create.getByLabel('Edition name').fill('Deluxe');
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    const deluxe = await openNamedEditor(page, 'Deluxe');
                    const deluxeOwned = deluxe.getByRole('group', {
                        name: 'Owned formats',
                    });
                    let failRead = false;
                    await page.route(
                        `**/api/wishlist/${id(9)}`,
                        async (route) => {
                            if (route.request().method() === 'PUT') {
                                failRead = true;
                                await route.fulfill({
                                    status: 500,
                                    json: { error: 'Removal failed.' },
                                });
                            } else if (failRead) {
                                await route.fulfill({
                                    status: 500,
                                    json: { error: 'Read failed.' },
                                });
                            } else await route.continue();
                        },
                    );
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).check();
                    await owned.getByLabel('Remove from Wishlist').check();
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await owned
                        .getByRole('alert')
                        .getByText(
                            /Wishlist state could not be confirmed.*Reload/u,
                        )
                        .waitFor();
                    assert.equal(
                        await owned.getByLabel('Remove from Wishlist').count(),
                        0,
                    );
                    assert.equal(
                        await owned
                            .getByRole('button', { name: 'Save changes' })
                            .isDisabled(),
                        true,
                    );
                    await page
                        .getByText('Wishlist status unknown. Reload to check.')
                        .waitFor({ state: 'attached' });
                    await page.unroute(`**/api/wishlist/${id(9)}`);
                    await page.reload();
                    await visible(page, 'heading', 'Unofficial album');
                    await openStandard(page, 'Library');
                    await owned.getByLabel('Remove from Wishlist').waitFor();
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();

                    await openNamedEditor(page, 'Deluxe');
                    failRead = false;
                    await page.route(
                        `**/api/albums/${id(9)}/editions`,
                        async (route) => {
                            if (
                                route.request().method() === 'POST' &&
                                route.request().postDataJSON().action ===
                                    'remove'
                            ) {
                                failRead = true;
                                await route.fulfill({
                                    status: 500,
                                    json: { error: 'Removal failed.' },
                                });
                            } else if (
                                route.request().method() === 'GET' &&
                                failRead
                            ) {
                                await route.fulfill({
                                    status: 500,
                                    json: { error: 'Read failed.' },
                                });
                            } else await route.continue();
                        },
                    );
                    await deluxeOwned.getByLabel('Vinyl/LP').check();
                    await deluxeOwned
                        .getByLabel('Remove from Wishlist')
                        .check();
                    await deluxeOwned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await deluxe
                        .getByRole('alert')
                        .getByText(
                            /Wishlist state could not be confirmed.*Reload/u,
                        )
                        .waitFor();
                    assert.equal(
                        await deluxeOwned
                            .getByLabel('Remove from Wishlist')
                            .count(),
                        0,
                    );
                    assert.equal(
                        await deluxeOwned
                            .getByRole('button', {
                                name: 'Save Library changes',
                            })
                            .isDisabled(),
                        true,
                    );
                    assert.equal(
                        await deluxe
                            .getByRole('button', {
                                name: 'Save Wishlist changes',
                            })
                            .isDisabled(),
                        true,
                    );
                    await page.unroute(`**/api/albums/${id(9)}/editions`);
                    await page.reload();
                    await openNamedEditor(page, 'Deluxe');
                    await deluxeOwned
                        .getByLabel('Remove from Wishlist')
                        .waitFor();
                    await deluxe
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await deluxe
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await deluxeOwned
                        .getByRole('button', { name: 'Remove from Library' })
                        .click();
                    await deluxe
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await wish
                        .getByText('Album removed from Wishlist.')
                        .waitFor();
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await owned
                        .getByRole('button', { name: 'Save changes' })
                        .click();
                    await owned
                        .getByText('Album removed from Library.')
                        .waitFor();
                },
            );
            await t.test(
                'named editions can be created without selecting a release',
                async () => {
                    await page.goto(`${base}/albums/${id(1)}`);
                    await visible(page, 'heading', 'Kid A');
                    const createTrigger = page.getByRole('button', {
                        name: 'Create named edition',
                    });
                    assert.equal(
                        await page.getByLabel('Edition name').count(),
                        0,
                    );
                    await createTrigger.click();
                    let create = page.getByRole('dialog', {
                        name: 'Create named edition',
                    });
                    let nameInput = create.getByLabel('Edition name');
                    await nameInput.waitFor({ state: 'visible' });
                    await page.waitForFunction(
                        () =>
                            document.activeElement ===
                            document.getElementById('new-edition-name'),
                    );
                    assert.equal(
                        await nameInput.evaluate(
                            (element) => element === document.activeElement,
                        ),
                        true,
                    );
                    await page.keyboard.press('Shift+Tab');
                    await page.waitForFunction(() => {
                        const dialog =
                            document.querySelector('[role="dialog"]');
                        return dialog?.contains(document.activeElement);
                    });
                    assert.equal(
                        await create.evaluate((dialog) =>
                            dialog.contains(document.activeElement),
                        ),
                        true,
                    );
                    await nameInput.focus();
                    await nameInput.fill('Unfinished edition');
                    page.once('dialog', (dialog) => {
                        assert.equal(
                            dialog.message(),
                            'Discard unsaved Edition changes?',
                        );
                        dialog.dismiss();
                    });
                    await create.getByRole('button', { name: 'Close' }).click();
                    assert.equal(await create.isVisible(), true);
                    page.once('dialog', (dialog) => dialog.accept());
                    await page.keyboard.press('Escape');
                    await create.waitFor({ state: 'hidden' });
                    assert.equal(
                        await createTrigger.evaluate(
                            (element) => element === document.activeElement,
                        ),
                        true,
                    );
                    await createTrigger.click();
                    create = page.getByRole('dialog', {
                        name: 'Create named edition',
                    });
                    nameInput = create.getByLabel('Edition name');
                    await nameInput.waitFor({ state: 'visible' });
                    assert.equal(await nameInput.inputValue(), '');
                    let failCreate = true;
                    const editionsRoute = `**/api/albums/${id(1)}/editions`;
                    await page.route(editionsRoute, async (route) => {
                        if (
                            route.request().method() === 'POST' &&
                            route.request().postDataJSON().action ===
                                'create' &&
                            failCreate
                        )
                            await route.fulfill({
                                status: 503,
                                json: { error: 'Edition storage unavailable.' },
                            });
                        else await route.continue();
                    });
                    await nameInput.fill('Retry');
                    await create.getByLabel('Save to').selectOption('wishlist');
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create
                        .getByRole('alert')
                        .getByText('Edition storage unavailable.')
                        .waitFor();
                    assert.equal(
                        await create
                            .getByRole('button', { name: 'Create edition' })
                            .isDisabled(),
                        false,
                    );
                    failCreate = false;
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create
                        .getByRole('status')
                        .getByText('Edition created.')
                        .waitFor();
                    await page.unroute(editionsRoute);
                    await create.getByRole('button', { name: 'Close' }).click();
                    const retryEdition = await openNamedEditor(page, 'Retry');
                    page.once('dialog', (dialog) => {
                        assert.match(
                            dialog.message(),
                            /locally stored album metadata and corrections/u,
                        );
                        dialog.accept();
                    });
                    await retryEdition
                        .getByRole('button', {
                            name: 'Remove from Wishlist',
                        })
                        .click();
                    await retryEdition.waitFor({ state: 'hidden' });
                    assert.equal(
                        await createTrigger.evaluate(
                            (element) => element === document.activeElement,
                        ),
                        true,
                    );
                    await page.setViewportSize({ width: 390, height: 844 });
                    await createTrigger.click();
                    create = page.getByRole('dialog', {
                        name: 'Create named edition',
                    });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
                    await create.getByLabel('Edition name').focus();
                    await page.keyboard.type('Deluxe');
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    await page.setViewportSize({ width: 1280, height: 900 });
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create
                        .getByRole('alert')
                        .getByText('Choose at least one owned format.')
                        .waitFor();
                    assert.equal(
                        await create
                            .getByLabel('Edition name')
                            .getAttribute('aria-invalid'),
                        null,
                    );
                    assert.equal(
                        await create
                            .getByLabel('Vinyl/LP')
                            .getAttribute('aria-describedby'),
                        'new-edition-error',
                    );
                    await create.getByLabel('Save to').selectOption('wishlist');
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create
                        .getByRole('status')
                        .getByText('Edition created.')
                        .waitFor();

                    await create.getByLabel('Edition name').fill(' deluxe ');
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create
                        .getByRole('alert')
                        .getByText(/already exists/u)
                        .waitFor();
                    assert.equal(
                        await create
                            .getByLabel('Edition name')
                            .getAttribute('aria-invalid'),
                        'true',
                    );
                    await create.getByLabel('Edition name').fill('Live');
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create
                        .getByRole('status')
                        .getByText('Edition created.')
                        .waitFor();

                    let deluxe = await openNamedEditor(page, 'Deluxe');
                    const editionNameInput = deluxe.getByLabel('Edition name');
                    const editionNameId =
                        await editionNameInput.getAttribute('id');
                    assert.ok(editionNameId);
                    await page.waitForFunction(
                        (id) =>
                            document.activeElement ===
                            document.getElementById(id),
                        editionNameId,
                    );
                    assert.equal(
                        await editionNameInput.evaluate(
                            (element) => element === document.activeElement,
                        ),
                        true,
                    );
                    await deluxe
                        .getByLabel('Edition name')
                        .fill('Uncommitted rename');
                    page.once('dialog', (dialog) => dialog.dismiss());
                    await deluxe.getByRole('button', { name: 'Close' }).click();
                    assert.equal(await deluxe.isVisible(), true);
                    page.once('dialog', (dialog) => dialog.accept());
                    await page.keyboard.press('Escape');
                    await deluxe.waitFor({ state: 'hidden' });
                    assert.equal(
                        await page
                            .getByRole('region', { name: 'Deluxe edition' })
                            .getByRole('button', { name: 'Edit edition' })
                            .evaluate(
                                (element) => element === document.activeElement,
                            ),
                        true,
                    );
                    deluxe = await openNamedEditor(page, 'Deluxe');
                    await deluxe.getByLabel('Edition name').fill(' live ');
                    await deluxe
                        .getByRole('button', { name: 'Rename edition' })
                        .click();
                    await deluxe
                        .getByRole('alert')
                        .getByText(/already exists/u)
                        .waitFor();
                    assert.equal(
                        await deluxe
                            .getByLabel('Edition name')
                            .getAttribute('aria-invalid'),
                        'true',
                    );
                    let owned = deluxe.getByRole('group', {
                        name: 'Owned formats',
                    });
                    let wish = deluxe.getByRole('group', {
                        name: 'Desired formats',
                    });
                    await owned.getByLabel('Vinyl/LP').check();
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await deluxe
                        .getByRole('status')
                        .getByText('Library updated.')
                        .waitFor();
                    await wish.getByLabel('CD', { exact: true }).check();
                    await wish
                        .getByRole('button', { name: 'Save Wishlist changes' })
                        .click();
                    await deluxe
                        .getByRole('status')
                        .getByText('Wishlist updated.')
                        .waitFor();
                    await deluxe
                        .getByLabel('Edition name')
                        .fill('Deluxe Remastered');
                    await deluxe
                        .getByRole('button', { name: 'Rename edition' })
                        .click();
                    await page
                        .getByRole('dialog')
                        .getByRole('status')
                        .getByText('Edition renamed.')
                        .waitFor();
                    deluxe = await openNamedEditor(page, 'Deluxe Remastered');
                    await deluxe
                        .getByRole('status')
                        .getByText('Edition renamed.')
                        .waitFor();
                    owned = deluxe.getByRole('group', {
                        name: 'Owned formats',
                    });
                    wish = deluxe.getByRole('group', {
                        name: 'Desired formats',
                    });
                    assert.equal(
                        await owned.getByLabel('Vinyl/LP').isChecked(),
                        true,
                    );
                    assert.equal(
                        await wish
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );

                    const standard = page.locator('form').filter({
                        has: page.getByText(
                            'Digital means owned or downloaded music, not streaming access alone.',
                        ),
                    });
                    await openStandard(page, 'Library');
                    await standard.getByLabel('CD', { exact: true }).check();
                    await standard
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await standard.getByText('Library updated.').waitFor();
                    await page.goto(base);
                    const libraryCard = page.getByRole('link', {
                        name: /Kid A.*Deluxe Remastered.*Vinyl\/LP/u,
                    });
                    await libraryCard.waitFor();
                    assert.equal(
                        await page
                            .getByRole('list', { name: 'Library albums' })
                            .getByRole('listitem')
                            .count(),
                        1,
                    );
                    assert.doesNotMatch(
                        await libraryCard.innerText(),
                        /standard/iu,
                    );
                    await page.goto(`${base}/wishlist`);
                    await page
                        .getByRole('link', {
                            name: /Kid A.*Deluxe Remastered.*CD/u,
                        })
                        .waitFor();

                    failures = 50;
                    const catalogCount = requests.length;
                    await page.goto(`${base}/albums/${id(1)}`);
                    await visible(page, 'heading', 'Kid A');
                    deluxe = await openNamedEditor(page, 'Deluxe Remastered');
                    assert.equal(
                        await owned.getByLabel('Vinyl/LP').isChecked(),
                        true,
                    );
                    assert.equal(
                        await wish
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await openStandard(page, 'Library');
                    assert.equal(
                        await standard
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await openNamedEditor(page, 'Deluxe Remastered');
                    await owned.getByLabel('Vinyl/LP').uncheck();
                    await owned
                        .getByRole('button', { name: 'Save Library changes' })
                        .click();
                    await deluxe
                        .getByRole('status')
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await wish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await deluxe
                        .getByRole('status')
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await page.reload();
                    deluxe = await openNamedEditor(page, 'Deluxe Remastered');
                    await deluxe.getByLabel('Edition name').fill('Collector');
                    await deluxe
                        .getByRole('button', { name: 'Rename edition' })
                        .click();
                    await page
                        .getByRole('dialog')
                        .getByRole('status')
                        .getByText('Edition renamed.')
                        .waitFor();
                    const collector = await openNamedEditor(page, 'Collector');
                    await collector
                        .getByRole('status')
                        .getByText('Edition renamed.')
                        .waitFor();
                    await collector
                        .getByRole('group', { name: 'Owned formats' })
                        .getByLabel('Digital')
                        .check();
                    await collector
                        .getByRole('group', { name: 'Owned formats' })
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await collector
                        .getByRole('status')
                        .getByText('Library updated.')
                        .waitFor();
                    await openStandard(page, 'Library');
                    await standard.getByLabel('CD', { exact: true }).uncheck();
                    await standard
                        .getByRole('button', { name: 'Save changes' })
                        .click();
                    await standard
                        .getByText('Album removed from Library.')
                        .waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    const live = await openNamedEditor(page, 'Live');
                    await live
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await live
                        .getByRole('status')
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await openNamedEditor(page, 'Collector');
                    page.once('dialog', (dialog) => dialog.dismiss());
                    await collector
                        .getByRole('button', { name: 'Remove from Library' })
                        .click();
                    await collector
                        .getByRole('button', { name: 'Remove from Library' })
                        .waitFor();
                    page.once('dialog', (dialog) => dialog.accept());
                    await collector
                        .getByRole('button', { name: 'Remove from Library' })
                        .click();
                    await collector.waitFor({ state: 'detached' });
                    const remaining = await page.request.get(
                        `${base}/api/albums/${id(1)}/editions`,
                    );
                    assert.deepEqual(await remaining.json(), {
                        album: null,
                        userFormats: [],
                        editions: [],
                    });
                    assert.equal(requests.length, catalogCount);
                    failures = 0;
                    create = await openNamedCreation(page);
                    await create.getByLabel('Edition name').fill('Bonus');
                    await create.getByLabel('Save to').selectOption('wishlist');
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    const bonus = await openNamedEditor(page, 'Bonus');
                    await bonus.waitFor();
                    failures = 50;
                    const offlineCount = requests.length;
                    await openStandard(page, 'Library');
                    await standard.getByLabel('CD', { exact: true }).check();
                    await standard
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await standard.getByText('Library updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await openNamedEditor(page, 'Bonus');
                    await bonus
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await bonus
                        .getByRole('status')
                        .getByText('Edition removed from list.')
                        .waitFor();
                    await openStandard(page, 'Library');
                    await standard.getByLabel('CD', { exact: true }).uncheck();
                    page.once('dialog', (dialog) => dialog.accept());
                    await standard
                        .getByRole('button', { name: 'Save changes' })
                        .click();
                    await bonus.waitFor({ state: 'detached' });
                    assert.equal(requests.length, offlineCount);
                    failures = 0;
                },
            );
            await t.test(
                'released-format evidence is independent and editable offline',
                { only: evidenceOnly },
                async () => {
                    await page.goto(`${base}/albums/${id(1)}`);
                    await visible(page, 'heading', 'Kid A');
                    const evidenceTrigger = page
                        .getByRole('button', {
                            name: 'Edit released-format evidence',
                            exact: true,
                        })
                        .first();
                    await page
                        .getByText('Known released formats: Unknown')
                        .waitFor();
                    await evidenceTrigger.click();
                    let evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    let evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    assert.equal(
                        await evidence.getByLabel('Cassette').isDisabled(),
                        true,
                    );
                    await evidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await evidenceDialog.waitFor({ state: 'hidden' });
                    assert.equal(await evidenceDialog.isVisible(), false);
                    assert.equal(await isFocused(evidenceTrigger), true);
                    const owned = page.getByRole('group', {
                        name: 'Owned formats',
                    });
                    await openStandard(page, 'Library');
                    await owned.getByLabel('CD', { exact: true }).check();
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await page.getByText('Library updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page
                        .getByRole('button', { name: 'Manage Wishlist' })
                        .click();
                    const wishlist = page
                        .getByRole('dialog')
                        .getByRole('group', { name: 'Desired formats' });
                    await wishlist.getByLabel('Vinyl/LP').check();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await page.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();

                    await page.setViewportSize({ width: 320, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
                    await evidenceTrigger.click();
                    evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    await evidenceDialog
                        .getByText(/missing evidence means unknown/iu)
                        .waitFor();
                    await waitForFocus(page, evidence.getByLabel('Vinyl/LP'));
                    assert.equal(
                        await isFocused(evidence.getByLabel('Vinyl/LP')),
                        true,
                    );
                    await page.keyboard.press('Shift+Tab');
                    const closeEvidence = evidenceDialog.getByRole('button', {
                        name: 'Close',
                    });
                    await waitForFocus(page, closeEvidence);
                    assert.equal(await isFocused(closeEvidence), true);
                    await page.keyboard.press('Tab');
                    await waitForFocus(page, evidence.getByLabel('Vinyl/LP'));
                    assert.equal(
                        await isFocused(evidence.getByLabel('Vinyl/LP')),
                        true,
                    );
                    await evidence.getByLabel('Cassette').focus();
                    assert.equal(
                        await isFocused(evidence.getByLabel('Cassette')),
                        true,
                    );
                    await evidence.getByLabel('Cassette').check();
                    page.once('dialog', (dialog) => dialog.dismiss());
                    await page.keyboard.press('Escape');
                    assert.equal(await evidenceDialog.isVisible(), true);
                    assert.equal(
                        await evidence.getByLabel('Cassette').isChecked(),
                        true,
                    );
                    page.once('dialog', (dialog) => dialog.accept());
                    await page.keyboard.press('Escape');
                    await evidenceDialog.waitFor({ state: 'hidden' });
                    assert.equal(await evidenceDialog.isVisible(), false);
                    assert.equal(await isFocused(evidenceTrigger), true);
                    await evidenceTrigger.click();
                    evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    await evidence.getByLabel('Cassette').focus();
                    await page.keyboard.press('Space');
                    assert.equal(
                        await evidence.getByLabel('Cassette').isChecked(),
                        true,
                    );
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    await page.setViewportSize({ width: 1280, height: 900 });
                    const evidenceRoute = '**/api/albums/*/editions';
                    await page.route(evidenceRoute, async (route) => {
                        if (route.request().method() === 'POST') {
                            await new Promise((resolve) =>
                                setTimeout(resolve, 200),
                            );
                            await route.continue();
                        } else await route.continue();
                    });
                    await evidence
                        .getByRole('button', { name: 'Save evidence' })
                        .click();
                    await evidenceDialog
                        .getByRole('status')
                        .getByText('Saving evidence...')
                        .waitFor();
                    await evidenceDialog
                        .getByText('Format evidence saved.')
                        .waitFor();
                    await page
                        .getByText('Known released formats: Cassette')
                        .waitFor();
                    await page.unroute(evidenceRoute);
                    await evidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    failures = 50;
                    const catalogCount = requests.length;
                    await page.reload();
                    await visible(page, 'heading', 'Kid A');
                    await evidenceTrigger.click();
                    evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    assert.equal(
                        await evidence.getByLabel('Cassette').isChecked(),
                        true,
                    );
                    await openStandard(page, 'Library');
                    assert.equal(
                        await page
                            .getByRole('group', { name: 'Owned formats' })
                            .getByLabel('CD', { exact: true })
                            .isChecked(),
                        true,
                    );
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await evidenceTrigger.click();
                    evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    await evidence.getByLabel('Cassette').uncheck();
                    await evidence
                        .getByRole('button', { name: 'Save evidence' })
                        .click();
                    await evidenceDialog
                        .getByText('Format evidence saved.')
                        .waitFor();
                    await evidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page.reload();
                    await visible(page, 'heading', 'Kid A');
                    await evidenceTrigger.click();
                    evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    assert.equal(
                        await evidence.getByLabel('Cassette').isChecked(),
                        false,
                    );
                    const create = await openNamedCreation(page);
                    await create.getByLabel('Edition name').fill('Deluxe');
                    await create.getByLabel('Save to').selectOption('wishlist');
                    await create.getByLabel('Vinyl/LP').check();
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create.getByRole('button', { name: 'Close' }).click();
                    const deluxeRegion = page.getByRole('region', {
                        name: 'Deluxe edition',
                    });
                    const namedEvidenceTrigger = deluxeRegion.getByRole(
                        'button',
                        { name: 'Edit released-format evidence' },
                    );
                    await namedEvidenceTrigger.click();
                    let namedEvidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    let namedEvidence = namedEvidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    await namedEvidence.getByLabel('Digital').check();
                    await namedEvidence
                        .getByRole('button', { name: 'Save evidence' })
                        .click();
                    await namedEvidenceDialog
                        .getByText('Format evidence saved.')
                        .waitFor();
                    await namedEvidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page.reload();
                    await deluxeRegion.waitFor();
                    await namedEvidenceTrigger.click();
                    namedEvidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    namedEvidence = namedEvidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    assert.equal(
                        await namedEvidence.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await namedEvidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    const deluxe = await openNamedEditor(page, 'Deluxe');
                    assert.equal(
                        await deluxe
                            .getByRole('group', { name: 'Desired formats' })
                            .getByLabel('Vinyl/LP')
                            .isChecked(),
                        true,
                    );
                    await deluxe.getByRole('button', { name: 'Close' }).click();
                    await evidenceTrigger.click();
                    evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    assert.equal(
                        await evidence.getByLabel('Digital').isChecked(),
                        false,
                    );
                    await evidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await namedEvidenceTrigger.click();
                    namedEvidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    namedEvidence = namedEvidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    await namedEvidence.getByLabel('Digital').uncheck();
                    await namedEvidence
                        .getByRole('button', { name: 'Save evidence' })
                        .click();
                    await namedEvidenceDialog
                        .getByText('Format evidence saved.')
                        .waitFor();
                    await namedEvidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    const savedDeluxe = await openNamedEditor(page, 'Deluxe');
                    assert.equal(
                        await savedDeluxe
                            .getByRole('group', { name: 'Desired formats' })
                            .getByLabel('Vinyl/LP')
                            .isChecked(),
                        true,
                    );
                    await savedDeluxe
                        .getByRole('button', { name: 'Close' })
                        .click();
                    const routePattern = '**/api/albums/*/editions';
                    let evidenceFailure = 0;
                    await page.route(routePattern, async (route) => {
                        if (
                            route.request().method() === 'POST' &&
                            evidenceFailure === 1
                        ) {
                            await route.fulfill({
                                status: 400,
                                json: {
                                    error: 'Format evidence is invalid.',
                                },
                            });
                        } else if (
                            route.request().method() === 'POST' &&
                            evidenceFailure === 2
                        ) {
                            await route.fulfill({
                                status: 503,
                                json: {
                                    error: 'Evidence storage unavailable.',
                                },
                            });
                        } else await route.continue();
                    });
                    await evidenceTrigger.click();
                    evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    await evidence.getByLabel('Vinyl/LP').check();
                    evidenceFailure = 1;
                    await evidence
                        .getByRole('button', { name: 'Save evidence' })
                        .click();
                    await evidenceDialog
                        .getByRole('alert')
                        .getByText('Format evidence is invalid.')
                        .waitFor();
                    const fieldErrorId = await evidence
                        .getByLabel('Vinyl/LP')
                        .getAttribute('aria-describedby');
                    assert.equal(
                        await evidence.getAttribute('aria-describedby'),
                        fieldErrorId,
                    );
                    assert.equal(
                        await evidenceDialog
                            .getByRole('alert')
                            .getAttribute('id'),
                        fieldErrorId,
                    );
                    evidenceFailure = 2;
                    await evidence
                        .getByRole('button', { name: 'Save evidence' })
                        .click();
                    await evidenceDialog
                        .getByRole('alert')
                        .getByText('Evidence storage unavailable.')
                        .waitFor();
                    await page.unroute(routePattern);
                    await evidence
                        .getByRole('button', { name: 'Save evidence' })
                        .click();
                    await evidenceDialog
                        .getByText('Format evidence saved.')
                        .waitFor();
                    await evidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page
                        .getByRole('button', { name: 'Edit Wishlist' })
                        .click();
                    const wishlistAfterEvidence = page
                        .getByRole('dialog')
                        .getByRole('group', { name: 'Desired formats' });
                    assert.equal(
                        await wishlistAfterEvidence
                            .getByLabel('Vinyl/LP')
                            .isChecked(),
                        true,
                    );
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    assert.equal(requests.length, catalogCount);
                    failures = 0;
                },
            );
            await t.test(
                'refresh is explicit and preserves collector corrections',
                async () => {
                    assert.equal(
                        (
                            await page.request.post(
                                `${base}/api/albums/not-an-id/refresh`,
                            )
                        ).status(),
                        400,
                    );
                    assert.equal(
                        (
                            await page.request.post(
                                `${base}/api/albums/${id(11)}/refresh`,
                            )
                        ).status(),
                        404,
                    );
                    await page.goto(`${base}/albums/${id(11)}`);
                    await visible(page, 'heading', 'Refresh album');
                    const wish = page.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    await openStandard(page, 'Wishlist');
                    await wish.getByLabel('Digital').check();
                    await wish
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    const releases = page.getByRole('region', {
                        name: 'Catalog releases',
                    });
                    const releaseDisclosure = releases.locator('details');
                    const releaseSummary = releaseDisclosure.locator('summary');
                    assert.equal(await releaseDisclosure.count(), 1);
                    assert.equal(
                        await releaseDisclosure.evaluate(
                            (element) => (element as HTMLDetailsElement).open,
                        ),
                        false,
                    );
                    await releases
                        .getByRole('button', {
                            name: 'Discover catalog releases',
                        })
                        .click();
                    await releaseSummary.press('Enter');
                    await releases
                        .getByRole('heading', { name: 'Kid A' })
                        .waitFor();
                    await releaseSummary.press('Space');
                    assert.equal(
                        await releaseDisclosure.evaluate(
                            (element) => (element as HTMLDetailsElement).open,
                        ),
                        false,
                    );
                    await releaseSummary.press('Enter');
                    const create = await openNamedCreation(page);
                    await create
                        .getByLabel('Edition name')
                        .fill('Personal edition');
                    await create.getByLabel('Save to').selectOption('wishlist');
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create.getByRole('button', { name: 'Close' }).click();
                    let editionRegion = page.getByRole('region', {
                        name: 'Personal edition edition',
                    });
                    await editionRegion.waitFor();
                    let edition = await openNamedEditor(
                        page,
                        'Personal edition',
                    );
                    await edition
                        .getByLabel('Edition name')
                        .fill('My remaster');
                    await edition
                        .getByRole('button', { name: 'Rename edition' })
                        .click();
                    await page
                        .getByRole('dialog')
                        .getByRole('status')
                        .getByText('Edition renamed.')
                        .waitFor();
                    edition = await openNamedEditor(page, 'My remaster');
                    editionRegion = page.getByRole('region', {
                        name: 'My remaster edition',
                    });
                    await edition.getByText('Edition renamed.').waitFor();
                    const owned = edition.getByRole('group', {
                        name: 'Owned formats',
                    });
                    await owned.getByLabel('Vinyl/LP').check();
                    await owned
                        .getByRole('button', { name: 'Add to Library' })
                        .click();
                    await edition.getByText('Library updated.').waitFor();
                    await edition
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await edition.waitFor({ state: 'hidden' });
                    const namedEvidenceTrigger = editionRegion.getByRole(
                        'button',
                        { name: 'Edit released-format evidence' },
                    );
                    await namedEvidenceTrigger.click();
                    const evidenceDialog = page.getByRole('dialog', {
                        name: 'Released-format evidence',
                    });
                    const evidence = evidenceDialog.getByRole('group', {
                        name: 'Released-format evidence',
                    });
                    await evidence.getByLabel('Digital').check();
                    await evidenceDialog
                        .getByRole('button', { name: 'Save evidence' })
                        .click();
                    await evidenceDialog
                        .getByText('Format evidence saved.')
                        .waitFor();
                    await evidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await Promise.all([
                        page.waitForResponse(
                            (response) =>
                                response
                                    .url()
                                    .endsWith(`/albums/${id(11)}/editions`) &&
                                response.request().method() === 'POST' &&
                                response.ok(),
                        ),
                        releases
                            .getByLabel('Edition')
                            .selectOption({ label: 'My remaster' }),
                    ]);
                    const artworkUrl = `${base}/api/albums/${id(11)}/artwork`;
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        pixel,
                    );
                    refreshedAlbum = true;
                    refreshedRelease = true;
                    updatedArtwork = true;
                    const countBeforeReload = releaseRequests;
                    await page.reload();
                    await visible(page, 'heading', 'Refresh album');
                    assert.equal(
                        await releaseDisclosure.evaluate(
                            (element) => (element as HTMLDetailsElement).open,
                        ),
                        false,
                    );
                    await releaseSummary.press('Enter');
                    await releases
                        .getByRole('heading', { name: 'Kid A' })
                        .waitFor();
                    assert.equal(releaseRequests, countBeforeReload);
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        pixel,
                    );
                    await page.setViewportSize({ width: 390, height: 844 });
                    await page.evaluate(() => {
                        document.body.style.zoom = '2';
                    });
                    assert.equal(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
                    await page
                        .getByRole('button', {
                            name: 'Refresh catalog metadata',
                        })
                        .focus();
                    await page.keyboard.press('Enter');
                    await page.evaluate(() => {
                        document.body.style.zoom = '';
                    });
                    for (const width of [320, 768, 1280]) {
                        await page.setViewportSize({ width, height: 900 });
                        assert.equal(
                            await page.evaluate(
                                () =>
                                    document.documentElement.scrollWidth <=
                                    window.innerWidth,
                            ),
                            true,
                            `Album detail should fit at ${width}px`,
                        );
                    }
                    await page
                        .getByText('Catalog metadata refreshed.')
                        .waitFor({ timeout: 30_000 });
                    await visible(page, 'heading', 'Updated album');
                    await releaseSummary.press('Enter');
                    await releases
                        .getByRole('heading', { name: 'Updated release' })
                        .waitFor();
                    assert.equal(
                        await releases
                            .getByText(/Catalog results may be incomplete/u)
                            .count(),
                        0,
                    );
                    await releases
                        .getByText('Cassette', { exact: true })
                        .waitFor();
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        editionPixel,
                    );
                    const renamedEdition = await openNamedEditor(
                        page,
                        'My remaster',
                    );
                    const editionId = await renamedEdition
                        .getByLabel('Edition name')
                        .getAttribute('id');
                    assert.ok(editionId);
                    await renamedEdition
                        .getByRole('button', { name: 'Close' })
                        .click();
                    assert.equal(
                        await releases.getByLabel('Edition').inputValue(),
                        editionId.replace('edition-name-', ''),
                    );
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await wish.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    mediaMode = 'missing';
                    await page
                        .getByRole('button', {
                            name: 'Refresh catalog metadata',
                        })
                        .click();
                    await page
                        .getByText(/Catalog refresh is incomplete/u)
                        .waitFor({ timeout: 30_000 });
                    await releaseSummary.press('Enter');
                    await releases
                        .getByText('Cassette', { exact: true })
                        .waitFor();
                    mediaMode = 'blank';
                    await page
                        .getByRole('button', {
                            name: 'Refresh catalog metadata',
                        })
                        .click();
                    await page
                        .getByText(/Catalog refresh is incomplete/u)
                        .waitFor({ timeout: 30_000 });
                    await releaseSummary.press('Enter');
                    await releases
                        .getByText('Cassette', { exact: true })
                        .waitFor();
                    mediaMode = 'unsupported';
                    await page
                        .getByRole('button', {
                            name: 'Refresh catalog metadata',
                        })
                        .click();
                    await page
                        .getByText('Catalog metadata refreshed.')
                        .waitFor({ timeout: 30_000 });
                    await releaseSummary.press('Enter');
                    await releases
                        .getByText('Released formats unknown')
                        .waitFor();
                    mediaMode = 'normal';
                    for (const mode of ['partial', 'missing-id'] as const) {
                        creditMode = mode;
                        const response = await page.request.post(
                            `${base}/api/albums/${id(11)}/refresh`,
                        );
                        assert.equal((await response.json()).incomplete, true);
                        const metadata = await page.request.get(
                            `${base}/api/albums/${id(11)}/editions`,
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
                    failReleasePages = true;
                    await releases
                        .getByRole('button', {
                            name: 'Discover catalog releases',
                        })
                        .click();
                    const releaseError = releases.getByRole('alert');
                    await releaseError
                        .getByText(/MusicBrainz returned HTTP 500/u)
                        .waitFor();
                    failReleasePages = false;
                    await releaseError
                        .getByRole('button', { name: 'Retry' })
                        .click();
                    await releases
                        .getByRole('heading', { name: 'Updated release' })
                        .waitFor();
                    twoReleasePages = true;
                    mediaMode = 'missing';
                    await releases
                        .getByRole('button', {
                            name: 'Discover catalog releases',
                        })
                        .click();
                    await releaseSummary.press('Space');
                    await releases
                        .getByText(/Catalog results may be incomplete/u)
                        .waitFor();
                    assert.equal(
                        await releaseDisclosure.evaluate(
                            (element) => (element as HTMLDetailsElement).open,
                        ),
                        false,
                    );
                    await releaseSummary.press('Enter');
                    await releases
                        .getByRole('heading', { name: 'Bonus release' })
                        .waitFor();
                    await releases
                        .getByRole('heading', { name: 'Updated release' })
                        .waitFor();
                    assert.equal(
                        await releaseSummary.textContent(),
                        'Saved catalog releases (2)',
                    );
                    await releases
                        .getByText(/Catalog results may be incomplete/u)
                        .waitFor();
                    twoReleasePages = false;
                    mediaMode = 'normal';
                    await openNamedEditor(page, 'My remaster');
                    assert.equal(
                        await owned.getByLabel('Vinyl/LP').isChecked(),
                        true,
                    );
                    await edition
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await edition.waitFor({ state: 'hidden' });
                    await namedEvidenceTrigger.click();
                    assert.equal(
                        await evidence.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await evidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page.reload();
                    await visible(page, 'heading', 'Updated album');
                    edition = await openNamedEditor(page, 'My remaster');
                    assert.equal(
                        await owned.getByLabel('Vinyl/LP').isChecked(),
                        true,
                    );
                    await edition
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await edition.waitFor({ state: 'hidden' });
                    await namedEvidenceTrigger.click();
                    assert.equal(
                        await evidence.getByLabel('Digital').isChecked(),
                        true,
                    );
                    await evidenceDialog
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await wish.getByLabel('Digital').isChecked(),
                        true,
                    );
                    refreshedAlbum = false;
                    refreshedRelease = false;
                    updatedArtwork = false;
                },
            );
            await t.test(
                'saved formats remain editable while a refresh is waiting',
                async () => {
                    await page.goto(`${base}/albums/${id(11)}`);
                    await visible(page, 'heading', 'Updated album');
                    const wish = page.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    const pattern = '**/api/albums/*/refresh';
                    let releaseGate: () => void = () => {};
                    const gate = new Promise<void>((resolveGate) => {
                        releaseGate = resolveGate;
                    });
                    await page.route(pattern, async (route) => {
                        await gate;
                        await route.continue();
                    });
                    refreshedAlbum = true;
                    try {
                        await page
                            .getByRole('button', {
                                name: 'Refresh catalog metadata',
                            })
                            .click();
                        await page
                            .getByText('Refreshing catalog metadata...')
                            .waitFor();
                        await openStandard(page, 'Wishlist');
                        assert.equal(
                            await wish.getByLabel('Cassette').isEnabled(),
                            true,
                        );
                        await wish.getByLabel('Cassette').check();
                        await wish
                            .getByRole('button', {
                                name: 'Save Wishlist changes',
                            })
                            .click();
                        await wish.getByText('Wishlist updated.').waitFor();
                        await page
                            .getByRole('dialog')
                            .getByRole('button', { name: 'Close' })
                            .click();
                    } finally {
                        releaseGate();
                    }
                    await page
                        .getByText('Catalog metadata refreshed.')
                        .waitFor({ timeout: 30_000 });
                    await page.unroute(pattern);
                    await page.reload();
                    await visible(page, 'heading', 'Updated album');
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await wish.getByLabel('Cassette').isChecked(),
                        true,
                    );
                    refreshedAlbum = false;
                },
            );
            await t.test(
                'failed and incomplete refresh retain editable saved data and can be retried',
                async () => {
                    await page.goto(`${base}/albums/${id(11)}`);
                    await visible(page, 'heading', 'Updated album');
                    const releases = page.getByRole('region', {
                        name: 'Catalog releases',
                    });
                    const releaseDisclosure = releases.locator('details');
                    const releaseSummary = releaseDisclosure.locator('summary');
                    const refresh = page.getByRole('button', {
                        name: 'Refresh catalog metadata',
                    });
                    const wish = page.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    const artworkUrl = `${base}/api/albums/${id(11)}/artwork`;
                    failLaterReleasePage = true;
                    refreshedRelease = true;
                    updatedArtwork = true;
                    await refresh.click();
                    await page
                        .getByText(/Catalog refresh is incomplete/u)
                        .waitFor({ timeout: 30_000 });
                    const cursorKey = `discfolio-refresh:${id(11)}`;
                    const cursor = await page.evaluate(
                        (key) =>
                            JSON.parse(sessionStorage.getItem(key) ?? 'null'),
                        cursorKey,
                    );
                    assert.equal(cursor.phase, 'releases');
                    assert.equal(cursor.offset, 1);
                    await releaseSummary.press('Enter');
                    await releases
                        .getByRole('heading', { name: 'Updated release' })
                        .waitFor();
                    failLaterReleasePage = false;
                    refreshedRelease = false;
                    failReleasePages = true;
                    artworkOffline = true;
                    await refresh.click();
                    await page
                        .getByText(/Catalog refresh is incomplete/u)
                        .waitFor({ timeout: 30_000 });
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        editionPixel,
                    );
                    await openStandard(page, 'Wishlist');
                    await wish.getByLabel('Cassette').check();
                    await wish
                        .getByRole('button', { name: 'Save Wishlist changes' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    failures = 50;
                    await refresh.click();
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
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await wish.getByLabel('Cassette').isChecked(),
                        true,
                    );
                    await wish.getByLabel('Digital').uncheck();
                    await wish
                        .getByRole('button', { name: 'Save Wishlist changes' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    failures = 0;
                    failReleasePages = false;
                    artworkOffline = false;
                    updatedArtwork = false;
                    await refresh.click();
                    await page
                        .getByText('Catalog metadata refreshed.')
                        .waitFor({ timeout: 30_000 });
                },
            );
            await t.test(
                'saved artwork falls back, survives restart, and is deleted only on final removal',
                async () => {
                    const albumId = id(3);
                    const artworkUrl = `${base}/api/albums/${albumId}/artwork`;
                    assert.equal(
                        (await page.request.get(artworkUrl)).status(),
                        404,
                    );
                    assert.equal(
                        artworkRequests.some((path) => path.includes(albumId)),
                        false,
                    );

                    await page.goto(`${base}/albums/${albumId}`);
                    await visible(page, 'heading', 'Live album');
                    const wish = page.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await wish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    const image = page.locator(
                        '.album-detail > .album-art img',
                    );
                    await image.waitFor();
                    await page.waitForFunction(() => {
                        const img = document.querySelector<HTMLImageElement>(
                            '.album-detail > .album-art img',
                        );
                        return img?.complete && img.naturalWidth > 0;
                    });
                    assert.deepEqual(
                        await (await page.request.get(artworkUrl)).body(),
                        pixel,
                    );

                    const create = await openNamedCreation(page);
                    await create.getByLabel('Edition name').fill('Deluxe');
                    await create.getByLabel('Save to').selectOption('wishlist');
                    await create
                        .getByRole('button', { name: 'Create edition' })
                        .click();
                    await create.getByRole('button', { name: 'Close' }).click();
                    await create.waitFor({ state: 'hidden' });
                    const deluxeRegion = page.getByRole('region', {
                        name: 'Deluxe edition',
                    });
                    await deluxeRegion.waitFor();
                    const deluxe = await openNamedEditor(page, 'Deluxe');
                    const inputId = await deluxe
                        .getByLabel('Edition name')
                        .getAttribute('id');
                    assert.ok(inputId);
                    assert.ok(inputId.startsWith('edition-name-'));
                    const namedUrl = `/api/albums/${albumId}/artwork?edition=${inputId.slice('edition-name-'.length)}`;
                    await deluxe.getByRole('button', { name: 'Close' }).click();
                    const catalogRegion = page.getByRole('region', {
                        name: 'Catalog releases',
                    });
                    await catalogRegion
                        .getByRole('button', {
                            name: 'Discover catalog releases',
                        })
                        .click();
                    await catalogRegion
                        .locator('details summary')
                        .press('Enter');
                    await catalogRegion
                        .getByLabel('Edition')
                        .selectOption({ label: 'Deluxe' });
                    const namedImage = deluxeRegion.locator('.album-art img');
                    await namedImage.waitFor();
                    await page.waitForFunction(() => {
                        const img = document.querySelector<HTMLImageElement>(
                            '[aria-label="Deluxe edition"] .album-art img',
                        );
                        return img?.complete && img.naturalWidth > 0;
                    });
                    assert.deepEqual(
                        await (
                            await page.request.get(`${base}${namedUrl}`)
                        ).body(),
                        pixel,
                    );
                    releaseArtworkAvailable = true;
                    await page.reload();
                    await deluxeRegion.waitFor();
                    await namedImage.waitFor();
                    assert.deepEqual(
                        await (
                            await page.request.get(`${base}${namedUrl}`)
                        ).body(),
                        editionPixel,
                    );

                    await stopApp(child!, () => logs);
                    child = startApp();
                    attachLogs(child);
                    await waitForApp(base, child, () => logs);
                    artworkOffline = true;
                    await page.goto(`${base}/wishlist`);
                    await page
                        .getByRole('link', { name: /Live album/u })
                        .click();
                    await openNamedEditor(page, 'Deluxe');
                    assert.deepEqual(
                        await (
                            await page.request.get(`${base}${namedUrl}`)
                        ).body(),
                        editionPixel,
                    );
                    await openStandard(page, 'Wishlist');
                    await wish
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await wish
                        .getByText('Album removed from Wishlist.')
                        .waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await openNamedEditor(page, 'Deluxe');
                    const representative = page.locator(
                        '.album-detail > .album-art img',
                    );
                    await representative.waitFor();
                    assert.deepEqual(
                        Buffer.from(
                            await representative.evaluate(
                                async (element: HTMLImageElement) =>
                                    Array.from(
                                        new Uint8Array(
                                            await (
                                                await fetch(element.src)
                                            ).arrayBuffer(),
                                        ),
                                    ),
                            ),
                        ),
                        editionPixel,
                    );
                    assert.deepEqual(
                        await (
                            await page.request.get(`${base}${namedUrl}`)
                        ).body(),
                        editionPixel,
                    );
                    page.once('dialog', async (dialog) => {
                        assert.match(dialog.message(), /cached artwork/u);
                        await dialog.dismiss();
                    });
                    await deluxe
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    assert.equal(
                        (await page.request.get(`${base}${namedUrl}`)).status(),
                        200,
                    );
                    page.once('dialog', (dialog) => dialog.accept());
                    await deluxe
                        .getByRole('button', { name: 'Remove from Wishlist' })
                        .click();
                    await deluxe.waitFor({ state: 'detached' });
                    assert.equal(
                        (await page.request.get(`${base}${namedUrl}`)).status(),
                        404,
                    );
                    await page.goto(`${base}/albums/${id(4)}`);
                    await visible(page, 'heading', 'Compilation');
                    const missingWish = page.locator('form').filter({
                        has: page.getByText(/Leave all formats unchecked/u),
                    });
                    await openStandard(page, 'Wishlist');
                    await missingWish
                        .getByRole('button', { name: 'Add to Wishlist' })
                        .click();
                    await missingWish.getByText('Wishlist updated.').waitFor();
                    await page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Close' })
                        .click();
                    await page
                        .locator('.album-detail > .album-art')
                        .getByText('No artwork')
                        .waitFor();
                    const failingArtwork = '**/api/albums/*/artwork?*';
                    await page.route(failingArtwork, (route) =>
                        route.fulfill({
                            status: 500,
                            json: {
                                error: 'Artwork storage failed. Please retry.',
                            },
                        }),
                    );
                    await page.reload();
                    await page
                        .getByRole('alert')
                        .getByText('Artwork storage failed. Please retry.')
                        .first()
                        .waitFor();
                    await openStandard(page, 'Wishlist');
                    assert.equal(
                        await missingWish
                            .getByRole('button', {
                                name: 'Remove from Wishlist',
                            })
                            .isVisible(),
                        true,
                    );
                    await page.unroute(failingArtwork);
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
