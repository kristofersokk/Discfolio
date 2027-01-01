import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { unlistedRelease as moved } from '@/demo-mode/fixtures';
import { confirmQuestion } from './support/confirmation.ts';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';

type List = 'library' | 'wishlist';

const dateAdded = '2024-03-05T10:00:00.000Z';
const second = {
    id: '50000000-0000-4000-8000-000000000021',
    title: 'Second pressing',
};
const entryTables = { library: 'copies', wishlist: 'wishlist_selections' };

function withDatabase<T>(path: string, work: (db: DatabaseSync) => T): T {
    const db = new DatabaseSync(path);
    try {
        db.exec('pragma busy_timeout = 5000');
        return work(db);
    } finally {
        db.close();
    }
}

/** The Album's saved Copies or wishes. */
const savedEntries = (path: string, list: List, albumId: string) =>
    withDatabase(path, (db) =>
        db
            .prepare(
                `select release_id as release, date_added as date,
                    ${list === 'library' ? 'format' : 'formats'} as format
                 from ${entryTables[list]} where album_id = ?
                 order by release_id`,
            )
            .all(albumId)
            .map((row) => ({ ...row })),
    );

/**
 * Dates the Copy of the moved Release and returns what puts it back into its
 * old Album, without the Copies saved in the new one, to move it again.
 */
function movableEntry(path: string) {
    return withDatabase(path, (db) => {
        db.prepare('update copies set date_added = ? where release_id = ?').run(
            dateAdded,
            moved.id,
        );
        const entry = db
            .prepare(
                'select edition_id as edition from copies where release_id = ?',
            )
            .get(moved.id);
        assert.ok(entry);
        return () =>
            withDatabase(path, (again) => {
                again
                    .prepare(
                        'update copies set album_id = ?, edition_id = ? where release_id = ?',
                    )
                    .run(moved.albumId, entry.edition!, moved.id);
                again
                    .prepare('delete from copies where album_id = ?')
                    .run(moved.movedTo.id);
            });
    });
}

/** Lists a second Release in the Edition of the moved one. */
const addSecondRelease = (path: string) =>
    withDatabase(path, (db) =>
        db
            .prepare(
                `insert into catalog_releases
                    (id, album_id, edition_id, title, status, date, formats, uncertain, source_ids, track_count, tracklist_fingerprint)
                 select ?, album_id, edition_id, ?, status, date, formats, uncertain, ?, track_count, tracklist_fingerprint
                 from catalog_releases where id = ?`,
            )
            .run(
                second.id,
                second.title,
                JSON.stringify({ musicbrainz: second.id }),
                moved.id,
            ),
    );

function libraryDialog(page: Page) {
    const dialog = page.getByRole('dialog', { name: 'Library Editions' });
    const strip = dialog.locator('[data-slot="release-elsewhere"]');
    return {
        dialog,
        strip,
        edition: dialog.getByRole('switch', { name: 'Standard edition' }),
        moved: dialog.getByRole('checkbox', {
            name: new RegExp(`^${moved.title}`, 'u'),
        }),
        second: dialog.getByRole('checkbox', { name: /^Second pressing/u }),
        vinyl: dialog.getByRole('checkbox', { name: 'Vinyl/LP' }),
        async move() {
            await strip.getByRole('button', { name: 'Move here' }).click();
            await strip.waitFor({ state: 'detached' });
        },
        // Both wait for the dialog to close, which a question would prevent.
        async save() {
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
        },
        async close() {
            await dialog.getByRole('button', { name: 'Close' }).click();
            await dialog.waitFor({ state: 'hidden' });
        },
    };
}

const releasesList = (page: Page) =>
    page.getByRole('region', { name: 'Releases', exact: true });

/** Opens the new Album's dialog, its Edition switched on, at its Releases. */
async function openPicker(page: Page, base: string) {
    await page.goto(`${base}/albums/${moved.movedTo.id}`);
    await releasesList(page)
        .locator('[data-slot="release-elsewhere"]')
        .first()
        .waitFor();
    return openPickerHere(page);
}

async function openPickerHere(page: Page) {
    await page.getByRole('button', { name: 'Album actions' }).click();
    await page.getByRole('menuitem', { name: 'Manage Library' }).click();
    const opened = libraryDialog(page);
    await opened.edition.check();
    await opened.dialog
        .getByText('Choose exact Releases', { exact: true })
        .click();
    await opened.moved.waitFor();
    return opened;
}

const withoutCovers = (page: Page) =>
    page.route('**/api/releases/*/artwork*', (route) =>
        route.fulfill({ status: 404 }),
    );

test(
    'an Edition switched on only for "Move here" adds nothing of its own',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-draft', async (base, page, database) => {
            await withoutCovers(page);
            const putBack = movableEntry(database);
            const dialog = await openPicker(page, base);

            // A failed move leaves the draft as it was.
            await page.route(
                '**/selections',
                (route) =>
                    route.fulfill({
                        status: 500,
                        json: { error: 'The entry is stuck.' },
                    }),
                { times: 1 },
            );
            await dialog.strip
                .getByRole('button', { name: 'Move here' })
                .click();
            await dialog.dialog.getByText('The entry is stuck.').waitFor();
            assert.equal(await dialog.edition.isChecked(), true);
            assert.equal(await dialog.moved.isChecked(), false);

            await dialog.move();
            assert.equal(await dialog.moved.isVisible(), true);
            assert.equal(await dialog.moved.isChecked(), true);
            const switchedOn = await dialog.edition.isChecked();
            await dialog.save();
            const onlyMoved = [
                {
                    release: moved.id,
                    date: dateAdded,
                    format: null,
                },
            ];
            assert.deepEqual(
                savedEntries(database, 'library', moved.movedTo.id),
                onlyMoved,
            );
            assert.equal(switchedOn, false);

            putBack();
            await openPicker(page, base);
            await dialog.move();
            await dialog.close();
            assert.deepEqual(
                savedEntries(database, 'library', moved.movedTo.id),
                onlyMoved,
            );
        }),
);

test(
    'a move keeps what was saved or ticked in its Edition',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-draft', async (base, page, database) => {
            const albumId = moved.movedTo.id;
            await withoutCovers(page);
            const putBack = movableEntry(database);
            addSecondRelease(database);
            const releasesAndFormats = () =>
                savedEntries(database, 'library', albumId).map(
                    ({ release, format }) => [release, format],
                );

            // Another Release ticked before the move, and a format after it.
            const dialog = await openPicker(page, base);
            await dialog.second.check();
            await dialog.move();
            assert.equal(await dialog.second.isChecked(), true);
            await dialog.edition.check();
            await dialog.vinyl.check();
            await dialog.save();
            assert.deepEqual(releasesAndFormats(), [
                [null, 'vinyl'],
                [moved.id, null],
                [second.id, null],
            ]);

            // Unticked again, the other Release leaves only the moved one.
            putBack();
            await openPicker(page, base);
            await dialog.second.check();
            await dialog.move();
            await dialog.second.uncheck();
            await dialog.save();
            assert.deepEqual(releasesAndFormats(), [[moved.id, null]]);

            // A Copy of the Edition without a Release, saved before.
            putBack();
            withDatabase(database, (db) =>
                db
                    .prepare(
                        `insert into copies (id, album_id, edition_id, release_id, format)
                         select ?, album_id, edition_id, null, 'vinyl' from catalog_releases where id = ?`,
                    )
                    .run('40000000-0000-4000-8000-000000000999', moved.id),
            );
            await openPicker(page, base);
            await dialog.move();
            assert.equal(await dialog.edition.isChecked(), true);
            await dialog.save();
            assert.deepEqual(releasesAndFormats(), [
                [null, 'vinyl'],
                [moved.id, null],
            ]);
        }),
);

test(
    'a move keeps an Edition switched on while its Releases were already open',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-draft', async (base, page, database) => {
            const albumId = moved.movedTo.id;
            await withoutCovers(page);
            const putBack = movableEntry(database);
            addSecondRelease(database);
            const addSecondCopy = (sameEntryAs: string) =>
                withDatabase(database, (db) => {
                    db.prepare('delete from copies where release_id = ?').run(
                        second.id,
                    );
                    db.prepare(
                        `insert into copies (id, album_id, edition_id, release_id)
                         select ?, album_id, edition_id, ? from ${sameEntryAs} = ?`,
                    ).run(
                        '40000000-0000-4000-8000-000000000999',
                        second.id,
                        moved.id,
                    );
                });
            const wholeEditionAndBoth = [
                [null, 'vinyl'],
                [moved.id, null],
                [second.id, null],
            ];
            const releasesAndFormats = () =>
                savedEntries(database, 'library', albumId).map(
                    ({ release, format }) => [release, format],
                );

            // Opened from the row of a Release that is owned here.
            addSecondCopy('catalog_releases where id');
            await page.goto(`${base}/albums/${albumId}`);
            await releasesList(page)
                .getByRole('listitem')
                .filter({ hasText: second.title })
                .getByRole('button', { name: 'In Library: edit collection…' })
                .click();
            const dialog = libraryDialog(page);
            await dialog.edition.check();
            await dialog.move();
            assert.equal(await dialog.edition.isChecked(), true);
            await dialog.vinyl.check();
            await dialog.save();
            assert.deepEqual(releasesAndFormats(), wholeEditionAndBoth);

            // Switched on again after a first move, before a second one.
            putBack();
            addSecondCopy('copies where release_id');
            await openPicker(page, base);
            assert.equal(await dialog.strip.count(), 2);
            await dialog.strip
                .first()
                .getByRole('button', { name: 'Move here' })
                .click();
            await dialog.strip.nth(1).waitFor({ state: 'detached' });
            assert.equal(await dialog.edition.isChecked(), false);
            await dialog.edition.check();
            await dialog.move();
            assert.equal(await dialog.edition.isChecked(), true);
            await dialog.vinyl.check();
            await dialog.save();
            assert.deepEqual(releasesAndFormats(), wholeEditionAndBoth);
        }),
);

test(
    'a move does not hide from the next save what another tab changed',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-draft', async (base, page, database) => {
            await withoutCovers(page);
            const dialog = await openPicker(page, base);
            withDatabase(database, (db) =>
                db
                    .prepare(
                        `insert into copies (id, album_id, edition_id, release_id, format)
                         select ?, album_id, edition_id, null, 'cassette' from catalog_releases where id = ?`,
                    )
                    .run('40000000-0000-4000-8000-000000000999', moved.id),
            );
            await dialog.move();
            await dialog.dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.dialog
                .getByRole('alert')
                .filter({ hasText: /^The Copies or wishes .* changed/u })
                .waitFor();
            assert.deepEqual(
                savedEntries(database, 'library', moved.movedTo.id).map(
                    ({ release, format }) => [release, format],
                ),
                [
                    [null, 'cassette'],
                    [moved.id, null],
                ],
            );
        }),
);

test(
    'the answer to a move leaves a dialog opened after it alone',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-draft', async (base, page) => {
            await withoutCovers(page);
            const moves = heldRequests();
            await page.route('**/selections', async (route) => {
                if (route.request().method() === 'POST') await moves.hold();
                await route.continue();
            });
            const dialog = await openPicker(page, base);
            await dialog.strip
                .getByRole('button', { name: 'Move here' })
                .click();
            await moves.held();
            // The dialog can be closed although the answer has not come.
            await dialog.dialog.getByRole('button', { name: 'Close' }).click();
            await confirmQuestion(page);
            await dialog.dialog.waitFor({ state: 'hidden' });

            await openPickerHere(page);
            moves.releaseAll();
            await dialog.strip.waitFor({ state: 'detached' });
            assert.equal(await dialog.moved.isChecked(), true);
            assert.equal(await dialog.edition.isChecked(), true);
        }),
);

test(
    'a wish ticked for removal is removed while its Edition is switched off',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-draft', async (base, page, database) => {
            await withoutCovers(page);
            addSecondRelease(database);
            // Saved before a Release could no longer be both owned and wanted.
            withDatabase(database, (db) => {
                for (const [table, id] of [
                    ['copies', '30000000-0000-4000-8000-000000000999'],
                    [
                        'wishlist_selections',
                        '40000000-0000-4000-8000-000000000999',
                    ],
                ] as const)
                    db.prepare(
                        `insert into ${table} (id, album_id, edition_id, release_id${table === 'copies' ? '' : ', formats'})
                         select ?, album_id, edition_id, id${table === 'copies' ? '' : ", '[]'"} from catalog_releases where id = ?`,
                    ).run(id, second.id);
            });
            await page.goto(`${base}/albums/${moved.movedTo.id}`);
            await releasesList(page)
                .getByRole('listitem')
                .filter({ hasText: second.title })
                .getByRole('button', { name: 'In Library: edit collection…' })
                .click();
            const dialog = libraryDialog(page);
            await dialog.move();
            assert.equal(await dialog.edition.isChecked(), false);
            await dialog.dialog
                .getByRole('checkbox', {
                    name: `Remove ${second.title} from Wishlist`,
                })
                .check();
            await dialog.save();
            assert.deepEqual(
                savedEntries(database, 'wishlist', moved.movedTo.id),
                [],
            );
            assert.deepEqual(
                savedEntries(database, 'library', moved.movedTo.id).map(
                    ({ release }) => release,
                ),
                [moved.id, second.id],
            );
        }),
);
