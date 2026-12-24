import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { chromium, type Page } from 'playwright';
import { createDatabaseConfig } from '@/db/config';

async function openAlbumMenuItem(page: Page, name: string) {
    await page.getByLabel('Album actions').click();
    await page.getByRole('menuitem', { name }).click();
}

test(
    'Edition picker offers the Releases of each Edition without implicit unspecified ownership',
    { timeout: 120_000 },
    async () => {
        const directory = mkdtempSync(
            join(process.cwd(), '.scratch', 'exact-browser-'),
        );
        const id = '00000000-0000-4000-8000-000000000001';
        const standardId = '00000000-0000-4000-8000-0000000000e1';
        const config = createDatabaseConfig(directory);
        const orm = await MikroORM.init({
            ...config,
            migrations: { ...config.migrations, snapshot: false },
        });
        await orm.migrator.up();
        const db = orm.em.getConnection();
        await db.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            [id, 'Example Album', 'Artist', '[]'],
        );
        await db.execute(
            'update saved_albums set metadata_values = ?, source_ids = ?, year = ? where id = ?',
            [
                JSON.stringify({
                    title: {
                        user: 'Example Album',
                        musicbrainz: 'Catalog album',
                        unknown: 'Legacy album',
                    },
                    artist: { unknown: 'Artist' },
                    year: { musicbrainz: '2001' },
                    credits: {
                        musicbrainz: [
                            {
                                id: null,
                                name: 'First artist',
                                joinPhrase: ' & ',
                            },
                            { id: null, name: 'Second artist', joinPhrase: '' },
                        ],
                    },
                }),
                JSON.stringify({ musicbrainz: id }),
                '2001',
                id,
            ],
        );
        await db.execute(
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition'), (?, ?, 'unknown', 'Unknown edition')",
            [standardId, id, '00000000-0000-4000-8000-000000000010', id],
        );
        for (const [releaseId, title, formats, editionId] of [
            [
                '00000000-0000-4000-8000-000000000002',
                'Multi format',
                '["cd","vinyl"]',
                standardId,
            ],
            [
                '00000000-0000-4000-8000-000000000003',
                'Unknown format',
                '[]',
                standardId,
            ],
            [
                '00000000-0000-4000-8000-000000000004',
                'Deluxe only',
                '["cd"]',
                '00000000-0000-4000-8000-000000000010',
            ],
        ])
            await db.execute(
                'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
                [releaseId, id, title, formats, editionId],
            );
        await db.execute(
            'update catalog_releases set uncertain = 0 where id = ?',
            ['00000000-0000-4000-8000-000000000002'],
        );
        await db.execute(
            'update catalog_releases set metadata_values = ?, source_ids = ?, vinyl_sizes = ?, vinyl_count = ?, media_known = 1 where id = ?',
            [
                JSON.stringify({
                    title: {
                        user: 'Multi format',
                        musicbrainz: 'Catalog release',
                    },
                    country: { 'locally-inferred': 'GB' },
                    formats: { musicbrainz: ['cassette'] },
                }),
                JSON.stringify({
                    musicbrainz: '00000000-0000-4000-8000-000000000002',
                }),
                '["12-inch"]',
                2,
                '00000000-0000-4000-8000-000000000002',
            ],
        );
        await db.execute(
            'update catalog_releases set metadata_values = ?, source_ids = ? where id = ?',
            [
                JSON.stringify({
                    title: { unknown: 'Older title' },
                }),
                '{}',
                '00000000-0000-4000-8000-000000000004',
            ],
        );
        await db.execute(
            'insert into catalog_releases (id, album_id, title, date, formats, edition_id) values (?, ?, ?, ?, ?, ?)',
            [
                '00000000-0000-4000-8000-000000000005',
                id,
                'Valid date',
                '2022-01',
                '[]',
                standardId,
            ],
        );
        await db.execute(
            'insert into catalog_releases (id, album_id, title, date, formats, edition_id) values (?, ?, ?, ?, ?, ?)',
            [
                '00000000-0000-4000-8000-000000000007',
                id,
                'Z invalid year',
                '0000',
                '[]',
                standardId,
            ],
        );
        await db.execute(
            'insert into catalog_releases (id, album_id, title, date, formats, edition_id) values (?, ?, ?, ?, ?, ?)',
            [
                '00000000-0000-4000-8000-000000000006',
                id,
                'Invalid date',
                'nonsense',
                '[]',
                standardId,
            ],
        );
        await orm.close();
        const server = createServer();
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const port = address.port;
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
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
                windowsHide: true,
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
                if (Date.now() > deadline) throw new Error(logs);
                await new Promise((resolve) => setTimeout(resolve, 250));
            }
            browser = await chromium.launch({
                env: { ...process.env, TEMP: directory, TMP: directory },
            });
            const page = await browser.newPage({
                viewport: { width: 390, height: 844 },
            });
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            await page.route(
                `**/api/albums/${id}/releases**`,
                async (route) => {
                    if (route.request().method() === 'PUT') {
                        await route.fulfill({
                            status: 503,
                            contentType: 'application/json',
                            body: JSON.stringify({
                                error: 'Discovery service unavailable.',
                            }),
                        });
                        return;
                    }
                    await route.continue();
                },
            );
            await page.route(`**/api/albums/${id}/refresh`, async (route) =>
                route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({ incomplete: false, next: null }),
                }),
            );
            await page.goto(`${base}/albums/${id}`);
            await page.waitForFunction(() => {
                const trigger = document.querySelector<HTMLButtonElement>(
                    '[aria-label="Album actions"]',
                );
                return trigger !== null && !trigger.disabled;
            });
            await page
                .getByRole('button', {
                    name: 'Release actions for Multi format',
                })
                .waitFor();
            await page.getByText('Discovery service unavailable.').waitFor();
            assert.equal(await page.getByLabel('Metadata origins').count(), 0);
            assert.equal(await page.getByText(/Discogs/u).count(), 0);
            const deluxeOnlyCard = page.getByRole('listitem').filter({
                has: page.getByRole('heading', { name: 'Deluxe only' }),
            });
            // Each Edition card names the Formats its Releases come in.
            const editionCard = (name: string) =>
                page.locator('.edition-card').filter({
                    has: page.getByRole('heading', { name, exact: true }),
                });
            assert.equal(
                await editionCard('Standard edition')
                    .locator('p')
                    .first()
                    .textContent(),
                'Formats: Vinyl/LP · CD',
            );
            assert.equal(
                await editionCard('Unknown edition')
                    .locator('p')
                    .first()
                    .textContent(),
                'Formats: CD',
            );
            // At 390px each Edition card is a row with its artwork left of
            // its name.
            const standardCard = editionCard('Standard edition');
            const artwork = await standardCard
                .locator('.album-art')
                .boundingBox();
            const heading = await standardCard
                .getByRole('heading', { name: 'Standard edition' })
                .boundingBox();
            assert.ok(artwork && heading);
            assert.ok(
                artwork.x + artwork.width <= heading.x,
                'the artwork sits left of the Edition name',
            );
            assert.ok(artwork.width <= 80, 'the artwork is small');
            assert.ok(
                heading.y < artwork.y + artwork.height,
                'the name sits beside the artwork, not below it',
            );
            // The name and Formats line line up with the first sleeve of
            // the Library icon below them, not with its button box.
            const iconGlyphLeft = await standardCard
                .locator('.edition-actions [data-slot="collection-icon"]')
                .first()
                .evaluate((svg) => {
                    // The first sleeve's outer edge sits at x = 2 of the
                    // 24-unit viewBox (x = 3 less half the stroke).
                    const box = svg.getBoundingClientRect();
                    return box.left + (2 * box.width) / 24;
                });
            const formatsLine = await standardCard
                .locator('p', { hasText: 'Formats:' })
                .boundingBox();
            assert.ok(formatsLine);
            for (const left of [heading.x, formatsLine.x])
                assert.ok(
                    Math.abs(left - iconGlyphLeft) <= 2,
                    `text at ${left} lines up with the icon at ${iconGlyphLeft}`,
                );
            // The Releases list groups each Release under its Edition's
            // header instead of naming the Edition in a chip.
            const releasesList = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            for (const [title, edition] of [
                ['Multi format', 'Standard edition'],
                ['Deluxe only', 'Unknown edition'],
            ] as const)
                await releasesList
                    .getByRole('region', { name: edition, exact: true })
                    .getByRole('heading', { name: title, level: 4 })
                    .waitFor();
            assert.equal(
                await releasesList.getByText(/^Edition: /u).count(),
                0,
            );
            await page.getByRole('button', { name: 'Album actions' }).click();
            await page
                .getByRole('menuitem', { name: 'View Album in MusicBrainz' })
                .waitFor();
            assert.equal(
                await page.getByRole('menuitem', { name: /Discogs/u }).count(),
                0,
            );
            await page.keyboard.press('Escape');
            await deluxeOnlyCard
                .getByRole('button', {
                    name: 'Release actions for Deluxe only',
                })
                .click();
            await page
                .getByRole('menuitem', { name: 'View metadata' })
                .waitFor();
            assert.deepEqual(
                await page.getByRole('menuitem').allTextContents(),
                [
                    // Phones put the Library and Wishlist actions in the menu.
                    'Add to Library',
                    'Add to Wishlist',
                    'Move to Edition…',
                    'View metadata',
                ],
            );
            await page.keyboard.press('Escape');
            const albumActions = page.getByRole('button', {
                name: 'Album actions',
            });
            await page.setViewportSize({ width: 320, height: 844 });
            await albumActions.focus();
            await page.keyboard.press('Enter');
            const albumMenu = page.getByRole('menu');
            await albumMenu.waitFor();
            assert.equal(
                await albumMenu
                    .getByRole('menuitem', {
                        name: 'Refresh releases',
                    })
                    .count(),
                1,
            );
            assert.equal(
                await albumMenu
                    .getByRole('menuitem', {
                        name: 'Refresh album metadata',
                    })
                    .count(),
                0,
            );
            const albumSource = albumMenu.getByRole('menuitem', {
                name: 'View Album in MusicBrainz',
            });
            assert.equal(
                await albumSource.getAttribute('href'),
                `https://musicbrainz.org/release-group/${id}`,
            );
            assert.equal(await albumSource.getAttribute('target'), '_blank');
            await albumMenu
                .getByRole('menuitem', { name: 'View metadata' })
                .focus();
            await page.keyboard.press('Enter');
            const albumMetadata = page.getByRole('dialog', {
                name: 'Album metadata',
            });
            await albumMetadata
                .getByText('Example Album', { exact: true })
                .waitFor();
            await albumMetadata
                .getByText('Catalog album', { exact: true })
                .waitFor();
            await albumMetadata
                .getByText('Legacy album', { exact: true })
                .waitFor();
            await albumMetadata
                .getByText('First artist & Second artist', { exact: true })
                .waitFor();
            assert.equal(
                await albumMetadata.evaluate(
                    (element) => element.scrollWidth <= element.clientWidth,
                ),
                true,
            );
            assert.equal(
                await albumMetadata
                    .getByText('Displayed', { exact: true })
                    .count(),
                3,
            );
            assert.equal(
                await albumMetadata
                    .getByText('Unknown', { exact: true })
                    .count(),
                2,
            );
            assert.equal(
                await albumMetadata.getByText('You', { exact: true }).count(),
                1,
            );
            await page.keyboard.press('Escape');
            await albumMetadata.waitFor({ state: 'hidden' });
            assert.equal(
                await albumActions.evaluate(
                    (element) => element === document.activeElement,
                ),
                true,
            );
            await page.setViewportSize({ width: 390, height: 844 });
            await albumActions.click();
            await albumMenu.waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
            await albumMenu.waitFor({ state: 'hidden' });

            // Editions are derived, so none can be added by hand.
            assert.equal(
                await page.getByRole('button', { name: 'Add edition' }).count(),
                0,
            );

            const editionActions = page.getByRole('button', {
                name: 'Standard edition actions',
            });
            await editionActions.click();
            const editionMenu = page.getByRole('menu');
            const editionRelease = editionMenu.getByRole('menuitem', {
                name: 'View Multi format in MusicBrainz',
            });
            assert.equal(
                await editionRelease.getAttribute('href'),
                'https://musicbrainz.org/release/00000000-0000-4000-8000-000000000002',
            );
            assert.equal(await editionRelease.getAttribute('target'), '_blank');
            await editionMenu
                .getByRole('menuitem', { name: 'View metadata' })
                .click();
            const editionMetadata = page.getByRole('dialog', {
                name: 'Edition metadata',
            });
            await editionMetadata
                .getByText('Standard edition', { exact: true })
                .waitFor();
            // Derived Editions infer both their name and their Release formats.
            await editionMetadata
                .getByText('Local inference', { exact: true })
                .first()
                .waitFor();
            assert.equal(
                await editionMetadata
                    .getByText('Local inference', { exact: true })
                    .count(),
                2,
            );
            assert.equal(
                await editionMetadata
                    .getByText('MusicBrainz', { exact: true })
                    .count(),
                0,
            );
            await page.keyboard.press('Escape');
            await editionMetadata.waitFor({ state: 'hidden' });
            await editionActions.click();
            await editionMenu.waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
            await editionMenu.waitFor({ state: 'hidden' });

            const releaseActions = page.getByRole('button', {
                name: 'Release actions for Multi format',
            });
            await releaseActions.click();
            const releaseMenu = page.getByRole('menu');
            const releaseSource = releaseMenu.getByRole('menuitem', {
                name: 'View Multi format in MusicBrainz',
            });
            assert.equal(
                await releaseSource.getAttribute('href'),
                'https://musicbrainz.org/release/00000000-0000-4000-8000-000000000002',
            );
            assert.equal(await releaseSource.getAttribute('target'), '_blank');
            assert.deepEqual(
                await releaseMenu.getByRole('menuitem').allTextContents(),
                [
                    // Phones put the Library and Wishlist actions in the menu.
                    'Add to Library',
                    'Add to Wishlist',
                    'Move to Edition…',
                    'View metadata',
                    'View in MusicBrainz',
                ],
            );
            await releaseMenu
                .getByRole('menuitem', { name: 'View metadata' })
                .click();
            const releaseMetadata = page.getByRole('dialog', {
                name: 'Release metadata',
            });
            await releaseMetadata
                .getByText('Multi format', { exact: true })
                .waitFor();
            await releaseMetadata
                .getByText('Catalog release', { exact: true })
                .waitFor();
            assert.equal(
                await releaseMetadata
                    .getByText('Data provided by Discogs.', { exact: true })
                    .count(),
                0,
            );
            await releaseMetadata
                .getByText('Local inference', { exact: true })
                .waitFor();
            await releaseMetadata
                .getByText('cd, vinyl', { exact: true })
                .waitFor();
            const displayedFormats = releaseMetadata
                .getByRole('row')
                .filter({ hasText: 'cd, vinyl' });
            await displayedFormats
                .getByText('Unknown', { exact: true })
                .waitFor();
            await displayedFormats
                .getByText('Displayed', { exact: true })
                .waitFor();
            await releaseMetadata
                .getByText('12-inch', { exact: true })
                .waitFor();
            await releaseMetadata
                .getByRole('row')
                .filter({ hasText: '12-inch' })
                .getByText('Displayed', { exact: true })
                .waitFor();
            await releaseMetadata
                .getByText('Unknown', { exact: true })
                .first()
                .waitFor();
            await page.keyboard.press('Escape');
            await releaseMetadata.waitFor({ state: 'hidden' });
            await releaseActions.click();
            await releaseMenu.waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
            await releaseMenu.waitFor({ state: 'hidden' });
            await page
                .getByRole('button', {
                    name: 'Release actions for Unknown format',
                })
                .click();
            await page.getByRole('menuitem', { name: 'View metadata' }).click();
            const unknownMetadata = page.getByRole('dialog', {
                name: 'Release metadata',
            });
            await unknownMetadata
                .getByText('Unknown format', { exact: true })
                .waitFor();
            await unknownMetadata
                .getByRole('row')
                .filter({ hasText: 'Unknown format' })
                .getByText('Unknown', { exact: true })
                .waitFor();
            assert.equal(
                await unknownMetadata
                    .getByText('MusicBrainz', { exact: true })
                    .count(),
                0,
            );
            await page.keyboard.press('Escape');
            await unknownMetadata.waitFor({ state: 'hidden' });

            const releaseRefreshRequest = page.waitForRequest(
                (request) =>
                    request.method() === 'PUT' &&
                    request.url().includes(`/api/albums/${id}/releases`),
            );
            await albumActions.click();
            await page
                .getByRole('menuitem', { name: 'Refresh releases' })
                .click();
            await releaseRefreshRequest;
            await page.getByText('Discovery service unavailable.').waitFor();
            const retryRequest = page.waitForRequest(
                (request) =>
                    request.method() === 'PUT' &&
                    request.url().includes(`/api/albums/${id}/releases`),
            );
            await page
                .getByRole('region', { name: 'Releases' })
                .getByRole('button', { name: 'Retry', exact: true })
                .click();
            await retryRequest;
            await page.getByText('Discovery service unavailable.').waitFor();

            await openAlbumMenuItem(page, 'Manage Library');
            const dialog = page.getByRole('dialog');
            await dialog
                .getByLabel('Standard edition', { exact: true })
                .check();
            const standard = dialog.getByRole('group', {
                name: 'Standard edition',
            });
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await standard
                .getByRole('checkbox', { name: /^Valid date/ })
                .waitFor();
            await standard
                .getByRole('checkbox', {
                    name: /^Multi format.*CD, Vinyl\/LP/u,
                })
                .waitFor();
            const releaseLabels = await standard
                .getByRole('heading', { level: 3 })
                .allTextContents();
            assert.ok(
                releaseLabels.findIndex((text) => text.includes('Valid date')) <
                    releaseLabels.findIndex((text) =>
                        text.includes('Invalid date'),
                    ),
            );
            assert.ok(
                releaseLabels.findIndex((text) =>
                    text.includes('Invalid date'),
                ) <
                    releaseLabels.findIndex((text) =>
                        text.includes('Z invalid year'),
                    ),
            );
            await standard
                .getByRole('checkbox', { name: /^Multi format/ })
                .check();
            await standard
                .getByRole('checkbox', {
                    name: /^Unknown format/,
                })
                .check();
            assert.equal(await standard.getByText('Deluxe only').count(), 0);
            assert.deepEqual(
                await (await page.request.get(`${base}/api/library`)).json(),
                [],
            );
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            const selections = await (
                await page.request.get(`${base}/api/albums/${id}/selections`)
            ).json();
            assert.equal(selections.libraryReleaseIds.length, 2);
            assert.equal(selections.editions[0].libraryFormats, null);
            // An owned Release cannot be wished for, and says why.
            await openAlbumMenuItem(page, 'Manage Wishlist');
            await dialog
                .getByLabel('Standard edition', { exact: true })
                .check();
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            const ownedChoice = standard.getByRole('checkbox', {
                name: /^Unknown format.*Already in your Library/u,
            });
            assert.equal(await ownedChoice.isDisabled(), true);
            page.once('dialog', (prompt) => prompt.accept());
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            // Wishes saved before that rule stay, and the rest of this test
            // covers them.
            const legacyOrm = await MikroORM.init({
                ...config,
                migrations: { ...config.migrations, snapshot: false },
            });
            for (const [wishId, releaseId] of [
                [
                    '00000000-0000-4000-8000-000000000097',
                    '00000000-0000-4000-8000-000000000002',
                ],
                [
                    '00000000-0000-4000-8000-000000000098',
                    '00000000-0000-4000-8000-000000000003',
                ],
            ])
                await legacyOrm.em
                    .getConnection()
                    .execute(
                        "insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, '[]')",
                        [wishId, id, selections.editions[0].id, releaseId],
                    );
            await legacyOrm.close();
            await page.reload();
            await openAlbumMenuItem(page, 'Manage Wishlist');
            await dialog
                .getByLabel('Standard edition', { exact: true })
                .check();
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await standard.getByRole('tab', { name: 'Unknown' }).click();
            assert.equal(await standard.getByText(/Multi format/).count(), 0);
            await standard
                .getByRole('checkbox', {
                    name: /^Unknown format/,
                })
                .check();
            await standard
                .getByRole('checkbox', { name: /^Valid date/u })
                .check();
            await standard.getByRole('tab', { name: 'Unknown' }).focus();
            await page.keyboard.press('ArrowRight');
            assert.equal(
                await standard
                    .getByRole('tab', { name: 'All' })
                    .getAttribute('aria-selected'),
                'true',
            );
            await standard.getByRole('tab', { name: 'CD' }).click();
            await standard
                .getByRole('checkbox', { name: /^Multi format/ })
                .check();
            await standard.getByRole('tab', { name: 'Vinyl/LP' }).click();
            assert.equal(
                await standard
                    .getByRole('checkbox', { name: /^Multi format/ })
                    .isChecked(),
                true,
            );
            await standard.getByRole('tab', { name: 'Unknown' }).click();
            assert.equal(await standard.getByText(/Multi format/).count(), 0);
            assert.equal(
                await standard
                    .getByRole('checkbox', {
                        name: /^Unknown format/,
                    })
                    .isChecked(),
                true,
            );
            await standard
                .getByLabel('Also add an unspecified Release')
                .check();
            await dialog.getByLabel('Unknown edition', { exact: true }).check();
            const deluxe = dialog.getByRole('group', {
                name: 'Unknown edition',
            });
            await deluxe
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await deluxe
                .getByRole('checkbox', { name: /^Deluxe only/ })
                .check();
            assert.equal(await deluxe.getByText(/Multi format/).count(), 0);
            // Each Release belongs to exactly one derived Edition.
            assert.equal(
                await deluxe
                    .getByText('Unknown format', { exact: true })
                    .count(),
                0,
            );
            // Each Edition's choices sit in a group named for the Edition:
            // its own switch, owned formats and exact Release filter.
            for (const name of ['Standard edition', 'Unknown edition']) {
                const group = dialog.getByRole('group', { name, exact: true });
                assert.equal(
                    await group.getByRole('switch', { name }).isChecked(),
                    true,
                );
                assert.equal(
                    await group
                        .getByRole('checkbox', { name: 'CD', exact: true })
                        .count(),
                    1,
                );
                assert.equal(
                    await group.getByRole('tab', { name: 'All' }).count(),
                    1,
                );
            }
            // The switch toggles its Edition.
            const standardSwitch = standard.getByRole('switch', {
                name: 'Standard edition',
            });
            await standardSwitch.uncheck();
            assert.equal(await standardSwitch.isChecked(), false);
            await standardSwitch.check();
            assert.equal(await standardSwitch.isChecked(), true);
            // On a phone, as this test's viewport is, the dialog stays inside
            // the screen.
            assert.deepEqual(
                await page.evaluate(() => {
                    const popup = document.querySelector('[role="dialog"]');
                    return {
                        page:
                            document.documentElement.scrollWidth <=
                            document.documentElement.clientWidth,
                        dialog:
                            popup !== null &&
                            popup.scrollWidth <= popup.clientWidth,
                    };
                }),
                { page: true, dialog: true },
            );
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            const both = await (
                await page.request.get(`${base}/api/albums/${id}/selections`)
            ).json();
            assert.equal(both.wishlistReleaseIds.length, 4);
            assert.equal(
                both.wishlistReleaseIds.filter(
                    (releaseId: string) =>
                        releaseId === '00000000-0000-4000-8000-000000000002',
                ).length,
                1,
            );
            assert.deepEqual(both.editions[0].wishlistFormats, []);
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog
                .getByLabel('Standard edition', { exact: true })
                .check();
            await standard.getByLabel('CD', { exact: true }).check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            const libraryBoth = await (
                await page.request.get(`${base}/api/albums/${id}/selections`)
            ).json();
            assert.deepEqual(libraryBoth.editions[0].libraryFormats, ['cd']);
            assert.equal(libraryBoth.libraryReleaseIds.length, 2);
            await albumActions.click();
            const metadataRefresh = page.getByRole('menuitem', {
                name: 'Refresh album metadata',
            });
            await metadataRefresh.waitFor();
            const metadataRefreshRequest = page.waitForRequest(
                (request) =>
                    request.method() === 'POST' &&
                    request.url().endsWith(`/api/albums/${id}/refresh`),
            );
            await metadataRefresh.click();
            await metadataRefreshRequest;
            await page.getByText('Catalog metadata refreshed.').waitFor();
            const duplicateOrm = await MikroORM.init({
                ...config,
                migrations: { ...config.migrations, snapshot: false },
            });
            await duplicateOrm.em
                .getConnection()
                .execute(
                    'insert into copies (id, album_id, edition_id, release_id) values (?, ?, ?, ?)',
                    [
                        '00000000-0000-4000-8000-000000000099',
                        id,
                        libraryBoth.editions[0].id,
                        '00000000-0000-4000-8000-000000000002',
                    ],
                );
            await duplicateOrm.close();
            await page.reload();
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog
                .getByText(/multiple Copies of an exact Release/i)
                .waitFor({ timeout: 2_000 });
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await standard.getByText(/2 Copies saved/).waitFor();
            await standard
                .getByLabel('Remove Multi format from Wishlist')
                .check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            let current = await (
                await page.request.get(`${base}/api/albums/${id}/selections`)
            ).json();
            assert.equal(
                current.libraryReleaseCopyCounts.find(
                    (item: { releaseId: string }) =>
                        item.releaseId ===
                        '00000000-0000-4000-8000-000000000002',
                ).count,
                2,
            );
            assert.equal(
                current.wishlistReleaseIds.includes(
                    '00000000-0000-4000-8000-000000000002',
                ),
                false,
            );
            assert.equal(
                current.wishlistReleaseIds.includes(
                    '00000000-0000-4000-8000-000000000003',
                ),
                true,
            );

            await openAlbumMenuItem(page, 'Manage Library');
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await standard
                .getByRole('checkbox', { name: /^Multi format/ })
                .uncheck();
            page.once('dialog', async (prompt) => {
                assert.match(prompt.message(), /all.*Copies/i);
                await prompt.accept();
            });
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            current = await (
                await page.request.get(`${base}/api/albums/${id}/selections`)
            ).json();
            assert.equal(
                current.libraryReleaseIds.includes(
                    '00000000-0000-4000-8000-000000000002',
                ),
                false,
            );
            assert.equal(
                current.libraryReleaseIds.includes(
                    '00000000-0000-4000-8000-000000000003',
                ),
                true,
            );
            await openAlbumMenuItem(page, 'Manage Library');
            await standard.getByLabel('CD', { exact: true }).uncheck();
            page.once('dialog', (prompt) => prompt.accept());
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            await openAlbumMenuItem(page, 'Manage Library');
            await dialog
                .getByLabel('Standard edition', { exact: true })
                .check();
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await standard
                .getByRole('checkbox', { name: /^Unknown format/ })
                .uncheck();
            page.once('dialog', (prompt) => prompt.accept());
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden', timeout: 5000 });
            current = await (
                await page.request.get(`${base}/api/albums/${id}/selections`)
            ).json();
            assert.deepEqual(current.libraryReleaseIds, []);
            assert.equal(
                (
                    await page.request.put(
                        `${base}/api/albums/${id}/selections`,
                        {
                            data: {
                                list: 'wishlist',
                                selections: [
                                    {
                                        editionId:
                                            '00000000-0000-4000-8000-000000000010',
                                        formats: [],
                                    },
                                ],
                            },
                        },
                    )
                ).status(),
                200,
            );
            await page.reload();
            await openAlbumMenuItem(page, 'Manage Wishlist');
            await dialog
                .getByLabel('Standard edition', { exact: true })
                .check();
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await standard
                .getByRole('checkbox', { name: /^Unknown format/ })
                .uncheck();
            page.once('dialog', (prompt) => prompt.accept());
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            current = await (
                await page.request.get(`${base}/api/albums/${id}/selections`)
            ).json();
            assert.equal(current.editions[0].wishlistFormats, null);
            assert.equal(
                current.wishlistReleaseIds.includes(
                    '00000000-0000-4000-8000-000000000003',
                ),
                false,
            );
            await page.route(`**/api/albums/${id}/selections`, (route) =>
                route.fulfill({
                    status: 503,
                    json: { error: 'Selections unavailable.' },
                }),
            );
            await page.reload();
            await page.getByText('Selections unavailable.').first().waitFor();
            await page.getByRole('button', { name: 'Album actions' }).click();
            await page.getByRole('menuitem', { name: 'View metadata' }).click();
            await page
                .getByRole('dialog', { name: 'Album metadata' })
                .getByText('Catalog album')
                .waitFor();
        } finally {
            await browser?.close();
            if (child.exitCode === null) {
                const exited = once(child, 'exit');
                child.kill();
                await exited;
            }
            rmSync(directory, { recursive: true, force: true });
        }
    },
);
