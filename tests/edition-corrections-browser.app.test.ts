import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { chromium, type Locator, type Request } from 'playwright';
import { createDatabaseConfig } from '@/db/config';
import { AlbumEntity } from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { deriveEditions } from '@/library/edition-derivation';
import { readUntil } from './support/read-until.ts';
import { waitForServer } from './support/wait-for-server.ts';

const id = '00000000-0000-4000-8000-000000000001';
const cd = '00000000-0000-4000-8000-0000000000c1';
const vinyl = '00000000-0000-4000-8000-0000000000c2';
const deluxe = '00000000-0000-4000-8000-0000000000c3';

/** Stores the Album, its Releases and their derived Editions. */
async function seed(directory: string) {
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
        const connection = orm.em.getConnection();
        await connection.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            [id, 'Example Album', 'Artist', '[]'],
        );
        const insert =
            'insert into catalog_releases (id, album_id, title, status, date, formats, uncertain, tracklist_fingerprint) values (?, ?, ?, ?, ?, ?, 0, ?)';
        await connection.execute(insert, [
            cd,
            id,
            'Example Album',
            'Official',
            '2020-01-01',
            '["cd"]',
            '["r1","r2"]',
        ]);
        // MusicBrainz lists no tracks for the vinyl, so it is Unknown.
        await connection.execute(insert, [
            vinyl,
            id,
            'Example Album (vinyl)',
            'Official',
            '2020-01-01',
            '["vinyl"]',
            null,
        ]);
        await connection.execute(insert, [
            deluxe,
            id,
            'Example Album (Deluxe)',
            'Official',
            '2020-06-01',
            '["digital"]',
            '["r1","r2","r3"]',
        ]);
        await connection.execute(
            'insert into release_discovery (album_id, completed_at) values (?, ?)',
            [id, new Date().toISOString()],
        );
        await queueWrite(orm, async (em) =>
            deriveEditions(em, await em.findOneOrFail(AlbumEntity, { id })),
        );
    } finally {
        await orm.close();
    }
}

test(
    'a collector moves a Release, renames an Edition, makes and deletes an Edition, and undoes the corrections',
    { timeout: 180_000 },
    async () => {
        const directory = mkdtempSync(
            join(process.cwd(), '.scratch', 'edition-corrections-browser-'),
        );
        await seed(directory);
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
            const page = await browser.newPage();
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            await page.goto(`${base}/albums/${id}`);
            const editions = page.getByRole('region', {
                name: 'Editions',
                exact: true,
            });
            const editionNames = () =>
                editions.getByRole('heading', { level: 3 }).allTextContents();
            const releaseCard = (title: string) =>
                page.getByRole('listitem').filter({
                    has: page.getByRole('heading', {
                        name: title,
                        exact: true,
                    }),
                });
            /** The Edition the Releases list groups the Release under. */
            const groupOf = async (title: string) => {
                // A moved Release's old row may still be animating out.
                await releaseCard(title).nth(1).waitFor({ state: 'detached' });
                return releaseCard(title).evaluate(
                    (element) =>
                        element.closest('.release-group')?.querySelector('h3')
                            ?.textContent,
                );
            };
            /** Waits until the focus is on the one element. */
            const waitForFocus = async (locator: Locator, message: string) =>
                assert.ok(
                    await readUntil(
                        async () =>
                            (await locator.count()) === 1 &&
                            (await locator.evaluate(
                                (element) => element === document.activeElement,
                            )),
                        Boolean,
                    ),
                    message,
                );
            await releaseCard('Example Album (vinyl)').waitFor();
            assert.deepEqual(await editionNames(), [
                'Standard edition',
                'Deluxe edition',
                'Unknown edition',
            ]);

            // Move the vinyl out of the Unknown edition.
            const vinylMenu = releaseCard('Example Album (vinyl)').getByRole(
                'button',
                {
                    name: 'Release actions for Example Album (vinyl)',
                },
            );
            await vinylMenu.click();
            await page
                .getByRole('menuitem', {
                    name: 'Move Example Album (vinyl) to another Edition',
                })
                .click();
            const moveDialog = page.getByRole('dialog', {
                name: 'Move Example Album (vinyl)',
            });
            await moveDialog.waitFor();
            assert.equal(
                await moveDialog
                    .getByRole('radio', {
                        name: /Unknown edition \(current\)/u,
                    })
                    .getAttribute('aria-checked'),
                'true',
            );
            await moveDialog
                .getByRole('radio', { name: /Standard edition/u })
                .click();
            await moveDialog
                .getByRole('button', { name: 'Move Release' })
                .click();
            await moveDialog.waitFor({ state: 'hidden' });
            await page.waitForFunction(
                () =>
                    document.activeElement?.getAttribute('aria-label') ===
                    'Release actions for Example Album (vinyl)',
            );
            assert.equal(
                await groupOf('Example Album (vinyl)'),
                'Standard edition',
            );
            // The Unknown edition lost its only Release.
            await editions
                .getByRole('heading', { name: 'Unknown edition' })
                .waitFor({ state: 'detached' });

            // The move is stored, so it is still there after a reload.
            await page.reload();
            await releaseCard('Example Album (vinyl)').waitFor();
            assert.equal(
                await groupOf('Example Album (vinyl)'),
                'Standard edition',
            );
            // An undo that fails says so, and leaves the focus on the menu
            // button.
            const undo = page.getByRole('menuitem', {
                name: 'Undo move of Example Album (vinyl) to Standard edition',
            });
            const undoWithKeyboard = async () => {
                await vinylMenu.press('Enter');
                await undo.press('Enter');
            };
            const moves = '**/api/albums/*/releases/*/edition';
            await page.route(moves, (route) =>
                route.fulfill({
                    status: 503,
                    json: { error: 'The move is stuck.' },
                }),
            );
            await undoWithKeyboard();
            await releaseCard('Example Album (vinyl)')
                .getByRole('alert')
                .filter({ hasText: 'The move is stuck.' })
                .waitFor();
            await waitForFocus(vinylMenu, 'the focus after a failed undo');
            await page.unroute(moves);

            // An undone move draws the Release again in its derived Edition,
            // where its new menu button takes the focus.
            await undoWithKeyboard();
            await editions
                .getByRole('heading', { name: 'Unknown edition' })
                .waitFor();
            await waitForFocus(vinylMenu, 'the focus after an undone move');
            assert.equal(
                await groupOf('Example Album (vinyl)'),
                'Unknown edition',
            );

            // Rename the Deluxe edition; a name another Edition shows is refused.
            const deluxeMenu = editions.getByRole('button', {
                name: 'Deluxe edition actions',
            });
            await deluxeMenu.click();
            await page
                .getByRole('menuitem', { name: 'Rename Deluxe edition' })
                .click();
            const renameDialog = page.getByRole('dialog', {
                name: 'Rename Deluxe edition',
            });
            const field = renameDialog.getByRole('textbox', {
                name: 'Edition name',
            });
            // The dialog moves the focus into the field once it has opened.
            await page.waitForFunction(
                () => document.activeElement?.tagName === 'INPUT',
            );
            await field.fill('standard edition');
            await renameDialog
                .getByRole('button', { name: 'Save name' })
                .click();
            await renameDialog
                .getByRole('alert')
                .filter({ hasText: 'already called Standard edition' })
                .waitFor();
            assert.equal(await field.getAttribute('aria-invalid'), 'true');
            await field.fill('Tour edition');
            // Two clicks before React re-renders the pending button send one
            // rename.
            const renames: string[] = [];
            const countRename = (request: Request) => {
                if (
                    request.method() === 'PUT' &&
                    request.url().endsWith('/name')
                )
                    renames.push(request.url());
            };
            page.on('request', countRename);
            await renameDialog
                .getByRole('button', { name: 'Save name' })
                .evaluate((button: HTMLButtonElement) => {
                    button.click();
                    button.click();
                });
            await renameDialog.waitFor({ state: 'hidden' });
            page.off('request', countRename);
            assert.equal(renames.length, 1);
            await editions
                .getByRole('heading', { name: 'Tour edition' })
                .waitFor();
            assert.equal(
                await editions
                    .locator('p', { hasText: 'Renamed by you' })
                    .textContent(),
                'Renamed by you · derived name: Renamed by you. Derived name: Deluxe edition',
            );
            assert.equal(
                await groupOf('Example Album (Deluxe)'),
                'Tour edition',
            );

            await editions
                .getByRole('button', { name: 'Tour edition actions' })
                .click();
            await page
                .getByRole('menuitem', {
                    name: 'Restore the derived name of Tour edition, Deluxe edition',
                })
                .click();
            await editions
                .getByRole('heading', { name: 'Deluxe edition' })
                .waitFor();
            assert.deepEqual(await editionNames(), [
                'Standard edition',
                'Deluxe edition',
                'Unknown edition',
            ]);

            // Move the vinyl to a new Edition the collector names.
            await vinylMenu.click();
            await page
                .getByRole('menuitem', {
                    name: 'Move Example Album (vinyl) to another Edition',
                })
                .click();
            await moveDialog.waitFor();
            // Arrowing onto "New Edition…" keeps focus in the options, so
            // the collector can arrow back.
            await moveDialog
                .getByRole('radio', { name: /Unknown edition \(current\)/u })
                .focus();
            await page.keyboard.press('ArrowDown');
            await moveDialog
                .getByRole('textbox', { name: 'New Edition name' })
                .waitFor();
            assert.equal(
                await page.evaluate(() =>
                    document.activeElement?.getAttribute('role'),
                ),
                'radio',
            );
            await page.keyboard.press('ArrowUp');
            await moveDialog
                .getByRole('radio', { name: /^New Edition…/u })
                .click();
            const nameField = moveDialog.getByRole('textbox', {
                name: 'New Edition name',
            });
            await nameField.waitFor();
            await page.waitForFunction(
                () => document.activeElement?.tagName === 'INPUT',
            );
            await moveDialog
                .getByRole('button', { name: 'Make Edition and move' })
                .click();
            await moveDialog
                .getByRole('alert')
                .filter({ hasText: 'Enter a name for the new Edition.' })
                .waitFor();
            await nameField.fill('deluxe EDITION');
            await moveDialog
                .getByRole('button', { name: 'Make Edition and move' })
                .click();
            await moveDialog
                .getByRole('alert')
                .filter({ hasText: 'already called Deluxe edition' })
                .waitFor();
            assert.equal(await nameField.getAttribute('aria-invalid'), 'true');
            await nameField.fill(' Bandcamp download ');
            // Two quick Enter presses make one Edition.
            const creations: string[] = [];
            const countCreation = (request: Request) => {
                if (
                    request.method() === 'POST' &&
                    request.url().endsWith('/editions')
                )
                    creations.push(request.url());
            };
            page.on('request', countCreation);
            await nameField.press('Enter');
            await page.keyboard.press('Enter');
            await moveDialog.waitFor({ state: 'hidden' });
            page.off('request', countCreation);
            assert.equal(creations.length, 1);
            await editions
                .getByRole('heading', { name: 'Bandcamp download' })
                .waitFor();
            const made = () =>
                editions.getByRole('article').filter({
                    has: page.getByRole('heading', {
                        name: 'Bandcamp download',
                    }),
                });
            assert.equal(
                await groupOf('Example Album (vinyl)'),
                'Bandcamp download',
            );

            // It is stored: after a reload it is still there, after the
            // named Editions, and says who made it.
            await page.reload();
            await releaseCard('Example Album (vinyl)').waitFor();
            await editions
                .getByRole('heading', { name: 'Bandcamp download' })
                .waitFor();
            assert.deepEqual(await editionNames(), [
                'Standard edition',
                'Deluxe edition',
                'Bandcamp download',
            ]);
            await made().getByText('Made by you').waitFor();

            // While the vinyl is in it, it cannot be deleted.
            await made()
                .getByRole('button', { name: 'Bandcamp download actions' })
                .click();
            await page
                .getByRole('menuitem', { name: 'View metadata' })
                .waitFor();
            assert.equal(
                await page
                    .getByRole('menuitem', { name: 'Delete Bandcamp download' })
                    .count(),
                0,
            );
            await page.keyboard.press('Escape');

            // Emptied, it stays until the collector deletes it.
            await vinylMenu.click();
            await page
                .getByRole('menuitem', {
                    name: 'Undo move of Example Album (vinyl) to Bandcamp download',
                })
                .click();
            await editions
                .getByRole('heading', { name: 'Unknown edition' })
                .waitFor();
            await made().getByText('No Releases').waitFor();
            await made()
                .getByRole('button', { name: 'Bandcamp download actions' })
                .click();
            await page
                .getByRole('menuitem', { name: 'Delete Bandcamp download' })
                .click();
            await made().waitFor({ state: 'detached' });
            await page.waitForFunction(
                () => document.activeElement?.textContent === 'Editions',
            );
            assert.deepEqual(await editionNames(), [
                'Standard edition',
                'Deluxe edition',
                'Unknown edition',
            ]);
        } catch (error) {
            throw new Error(`${String(error)}\n${logs}`, { cause: error });
        } finally {
            await browser?.close();
            child.kill();
            if (child.exitCode === null) await once(child, 'exit');
            rmSync(directory, { recursive: true, force: true });
        }
    },
);
