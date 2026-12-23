import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Page } from 'playwright';
import { seedDemoDatabase } from '@/demo-mode/seed';

// A demo Library Album whose Library Copy names its 1985 European CD.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const ownedDate = '1985-03-21';
// The 1985 US CD, which the test wishes for before the page loads.
const wantedDate = '1985-04-17';
const wantedId = '0136fad2-4d60-34c2-8fb6-f576cd5f9a18';
// The 1985 Australian vinyl, in neither list.
const otherDate = '1985';
// The 2011 digital Release, in the same Edition as the owned CD.
const digitalDate = '2011-01-11';

/** The row of the Release with this date in the Releases list. */
function releaseRow(page: Page, date: string) {
    return page
        .getByRole('region', { name: 'Releases', exact: true })
        .getByRole('listitem')
        .filter({ has: page.locator(`time[datetime="${date}"]`) });
}

/** Waits until the row's button has the expected `aria-pressed`. */
async function expectPressed(
    page: Page,
    date: string,
    name: 'Library' | 'Wishlist',
    pressed: boolean,
) {
    await releaseRow(page, date)
        .getByRole('button', { name, exact: true, pressed })
        .waitFor();
}

/**
 * Starts the app on a fresh demo database, opens a browser page limited to
 * it, and runs `work` with them, closing everything afterwards.
 */
async function withDemoApp(work: (base: string, page: Page) => Promise<void>) {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'release-row-actions-browser-'),
    );
    const configDirectory = join(directory, 'config');
    await seedDemoDatabase(configDirectory);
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
                DISCFOLIO_CONFIG_DIR: configDirectory,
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
        const deadline = Date.now() + 90_000;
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
        const page = await browser.newPage();
        await page.route('**/*', (route) =>
            new URL(route.request().url()).origin === base
                ? route.continue()
                : route.abort(),
        );
        await work(base, page);
    } catch (error) {
        throw new Error(`${String(error)}\n${logs}`, { cause: error });
    } finally {
        await browser?.close();
        child.kill();
        if (child.exitCode === null) await once(child, 'exit');
        rmSync(directory, { recursive: true, force: true });
    }
}

/** Wishes for the US CD through the API, before the page loads. */
async function wishForWanted(base: string) {
    const albumReleases = (await (
        await fetch(`${base}/api/albums/${noJacketRequired}/releases`)
    ).json()) as { releases: { id: string; editionId: string }[] };
    const wanted = albumReleases.releases.find(
        (release) => release.id === wantedId,
    );
    assert.ok(wanted);
    const wished = await fetch(
        `${base}/api/albums/${noJacketRequired}/selections`,
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                list: 'wishlist',
                selections: [
                    {
                        editionId: wanted.editionId,
                        formats: null,
                        releaseIds: [wanted.id],
                    },
                ],
            }),
        },
    );
    assert.equal(wished.status, 200, await wished.text());
}

test(
    'Release rows show and change Library and Wishlist membership',
    { timeout: 180_000 },
    () =>
        withDemoApp(async (base, page) => {
            // Wish for the US CD, so the list starts with one owned and one
            // wanted Release.
            await wishForWanted(base);

            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${noJacketRequired}`);

            // Desktop: every row has both buttons, pressed for its lists.
            await expectPressed(page, ownedDate, 'Library', true);
            await expectPressed(page, ownedDate, 'Wishlist', false);
            await expectPressed(page, wantedDate, 'Library', false);
            await expectPressed(page, wantedDate, 'Wishlist', true);
            await expectPressed(page, otherDate, 'Library', false);
            await expectPressed(page, otherDate, 'Wishlist', false);

            // Adding from the row shows a spinner until it is saved.
            let release = () => {};
            const held = new Promise<void>((resolve) => {
                release = resolve;
            });
            await page.route('**/selections', async (route) => {
                if (route.request().method() === 'PUT') await held;
                await route.continue();
            });
            const add = releaseRow(page, otherDate).getByRole('button', {
                name: 'Library',
                exact: true,
            });
            await add.click();
            await add.locator('[data-slot="spinner"]').waitFor();
            assert.equal(await add.isDisabled(), true);
            release();
            await expectPressed(page, otherDate, 'Library', true);
            assert.equal(await add.isDisabled(), false);
            await page.unroute('**/selections');

            // An on button opens the collection dialog at that Release,
            // where removing it is a deliberate step.
            const owned = releaseRow(page, ownedDate).getByRole('button', {
                name: 'Library',
                exact: true,
            });
            await owned.click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await dialog.waitFor();
            const ownedChoice = dialog.getByRole('checkbox', {
                name: new RegExp(`${ownedDate} .* already saved`, 'u'),
            });
            await ownedChoice.waitFor();
            assert.equal(await ownedChoice.isChecked(), true);
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await expectPressed(page, ownedDate, 'Library', true);
            await page.waitForFunction(
                () => document.activeElement?.textContent === 'Library',
            );

            // Moving a Release keeps its membership in its new Edition.
            await releaseRow(page, otherDate)
                .getByRole('button', {
                    name: 'Release actions for No Jacket Required',
                })
                .click();
            await page
                .getByRole('menuitem', {
                    name: 'Move No Jacket Required to another Edition',
                })
                .click();
            const moveDialog = page.getByRole('dialog', {
                name: 'Move No Jacket Required',
            });
            await moveDialog
                .getByRole('radio', { name: /^Deluxe edition/u })
                .click();
            await moveDialog
                .getByRole('button', { name: 'Move Release' })
                .click();
            await moveDialog.waitFor({ state: 'hidden' });
            await page
                .getByRole('region', { name: 'Deluxe edition', exact: true })
                .locator(`time[datetime="${otherDate}"]`)
                .waitFor();
            await expectPressed(page, otherDate, 'Library', true);

            // Phones: no buttons, display-only marks and menu items instead.
            await page.setViewportSize({ width: 390, height: 844 });
            await owned.waitFor({ state: 'hidden' });
            const ownedRow = releaseRow(page, ownedDate);
            const wantedRow = releaseRow(page, wantedDate);
            await ownedRow
                .getByText('In Library', { exact: true })
                .waitFor({ state: 'attached' });
            await wantedRow
                .getByText('In Wishlist', { exact: true })
                .waitFor({ state: 'attached' });
            assert.equal(
                await ownedRow
                    .getByText('In Wishlist', { exact: true })
                    .count(),
                0,
            );
            assert.equal(
                await ownedRow.getByRole('button', { name: /^In /u }).count(),
                0,
            );
            const menuItems = async (row: typeof ownedRow) => {
                await row
                    .getByRole('button', {
                        name: 'Release actions for No Jacket Required',
                    })
                    .click();
                const items = page.getByRole('menuitem');
                await items.first().waitFor();
                return (await items.allTextContents()).slice(0, 3);
            };
            assert.deepEqual(await menuItems(wantedRow), [
                'Add to Library',
                'Remove from Wishlist',
                'Move to Edition…',
            ]);
            // A wish without details is removed directly.
            await page
                .getByRole('menuitem', { name: 'Remove from Wishlist' })
                .click();
            await wantedRow
                .getByText('In Wishlist', { exact: true })
                .waitFor({ state: 'detached' });

            assert.deepEqual(await menuItems(ownedRow), [
                'Remove from Library',
                'Add to Wishlist',
                'Move to Edition…',
            ]);
            await page
                .getByRole('menuitem', { name: 'Add to Wishlist' })
                .click();
            await ownedRow
                .getByText('In Wishlist', { exact: true })
                .waitFor({ state: 'attached' });

            // Removing Copies opens the collection dialog.
            await menuItems(ownedRow);
            await page
                .getByRole('menuitem', { name: 'Remove from Library' })
                .click();
            await dialog.waitFor();
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await ownedRow
                .getByText('In Library', { exact: true })
                .waitFor({ state: 'attached' });
        }),
);

/** The Wishlist count the navigation shows. */
async function wishlistCount(page: Page) {
    const text = await page
        .locator('#navigation-wishlist-count-description')
        .textContent();
    return Number.parseInt(text ?? '', 10);
}

test(
    'adding a wished Release to the Library removes its wish',
    { timeout: 180_000 },
    () =>
        withDemoApp(async (base, page) => {
            await wishForWanted(base);
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            await expectPressed(page, wantedDate, 'Wishlist', true);
            await page.waitForFunction(() =>
                /\d/u.test(
                    document.querySelector(
                        '#navigation-wishlist-count-description',
                    )?.textContent ?? '',
                ),
            );
            const wishedAlbums = await wishlistCount(page);

            // From the row: the Release is in the Library only, and the
            // Album leaves the Wishlist count without a reload.
            await releaseRow(page, wantedDate)
                .getByRole('button', { name: 'Library', exact: true })
                .click();
            await expectPressed(page, wantedDate, 'Library', true);
            await expectPressed(page, wantedDate, 'Wishlist', false);
            await page.waitForFunction(
                (expected) =>
                    document
                        .querySelector('#navigation-wishlist-count-description')
                        ?.textContent?.startsWith(`${expected} `),
                wishedAlbums - 1,
            );

            // From the collection dialog: choosing a wished Release and
            // saving leaves it in the Library only.
            await releaseRow(page, digitalDate)
                .getByRole('button', { name: 'Wishlist', exact: true })
                .click();
            await expectPressed(page, digitalDate, 'Wishlist', true);
            await releaseRow(page, ownedDate)
                .getByRole('button', { name: 'Library', exact: true })
                .click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await dialog.waitFor();
            const digitalChoice = dialog.getByRole('checkbox', {
                name: new RegExp(`— ${digitalDate} —`, 'u'),
            });
            await digitalChoice.check();
            assert.equal(
                await dialog.getByText(/from Wishlist$/u).count(),
                0,
                'adding a Release offers no separate wish removal',
            );
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            await expectPressed(page, digitalDate, 'Library', true);
            await expectPressed(page, digitalDate, 'Wishlist', false);
            const saved = await (
                await fetch(`${base}/api/albums/${noJacketRequired}/selections`)
            ).json();
            assert.equal(
                saved.wishlistReleaseIds.length,
                0,
                JSON.stringify(saved.wishlistReleaseIds),
            );
        }),
);
