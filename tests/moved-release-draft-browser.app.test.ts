import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { unlistedRelease, unlistedWishedRelease } from '@/demo-mode/fixtures';
import { withDemoApp } from './support/demo-app.ts';

type List = 'library' | 'wishlist';
type Moved = typeof unlistedRelease;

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
 * Dates the entry of the moved Release and returns what puts it back into its
 * old Album, without the entries saved in the new one, to move it again.
 */
function movableEntry(path: string, list: List, moved: Moved) {
    const table = entryTables[list];
    return withDatabase(path, (db) => {
        db.prepare(
            `update ${table} set date_added = ? where release_id = ?`,
        ).run(dateAdded, moved.id);
        const entry = db
            .prepare(
                `select edition_id as edition from ${table} where release_id = ?`,
            )
            .get(moved.id);
        assert.ok(entry);
        return () =>
            withDatabase(path, (again) => {
                again
                    .prepare(
                        `update ${table} set album_id = ?, edition_id = ? where release_id = ?`,
                    )
                    .run(moved.albumId, entry.edition!, moved.id);
                for (const name of Object.values(entryTables))
                    again
                        .prepare(`delete from ${name} where album_id = ?`)
                        .run(moved.movedTo.id);
            });
    });
}

/** Lists a second Release in the Edition of the moved one. */
const addSecondRelease = (path: string, moved: Moved) =>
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

function dialogOf(page: Page, list: List, moved: Moved) {
    const dialog = page.getByRole('dialog', {
        name: list === 'library' ? 'Library Editions' : 'Wishlist Editions',
    });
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

/** Opens the new Album's dialog, its Edition switched on, at its Releases. */
async function openPicker(page: Page, base: string, list: List, moved: Moved) {
    await page.goto(`${base}/albums/${moved.movedTo.id}`);
    await page
        .getByRole('region', { name: 'Releases', exact: true })
        .locator('[data-slot="release-elsewhere"]')
        .waitFor();
    await page.getByRole('button', { name: 'Album actions' }).click();
    await page
        .getByRole('menuitem', {
            name: list === 'library' ? 'Manage Library' : 'Manage Wishlist',
        })
        .click();
    const opened = dialogOf(page, list, moved);
    await opened.edition.check();
    await opened.dialog
        .getByText('Choose exact Releases', { exact: true })
        .click();
    await opened.moved.waitFor();
    return opened;
}

/** Dismisses every browser question, so that nothing is dropped or removed. */
function recordQuestions(page: Page) {
    const questions: string[] = [];
    page.on('dialog', (question) => {
        questions.push(question.message());
        void question.dismiss();
    });
    return questions;
}

const withoutCovers = (page: Page) =>
    page.route('**/api/releases/*/artwork*', (route) =>
        route.fulfill({ status: 404 }),
    );

for (const [list, moved] of [
    ['wishlist', unlistedWishedRelease],
    ['library', unlistedRelease],
] as const)
    test(
        `an Edition switched on only for "Move here" adds nothing of its own to the ${list}`,
        { timeout: 180_000 },
        () =>
            withDemoApp('moved-release-draft', async (base, page, database) => {
                await withoutCovers(page);
                const questions = recordQuestions(page);
                const putBack = movableEntry(database, list, moved);
                const dialog = await openPicker(page, base, list, moved);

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
                        format: list === 'library' ? null : '[]',
                    },
                ];
                assert.deepEqual(
                    savedEntries(database, list, moved.movedTo.id),
                    onlyMoved,
                );
                assert.equal(switchedOn, false);

                putBack();
                await openPicker(page, base, list, moved);
                await dialog.move();
                await dialog.close();
                assert.deepEqual(questions, []);
                assert.deepEqual(
                    savedEntries(database, list, moved.movedTo.id),
                    onlyMoved,
                );
            }),
    );

test(
    'a move keeps what was saved or ticked in its Edition',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-draft', async (base, page, database) => {
            const moved = unlistedWishedRelease;
            const albumId = moved.movedTo.id;
            await withoutCovers(page);
            const questions = recordQuestions(page);
            const putBack = movableEntry(database, 'wishlist', moved);
            addSecondRelease(database, moved);
            const releasesAndFormats = () =>
                savedEntries(database, 'wishlist', albumId).map(
                    ({ release, format }) => [release, format],
                );

            // Another Release ticked before the move, and a format after it.
            const dialog = await openPicker(page, base, 'wishlist', moved);
            await dialog.second.check();
            await dialog.move();
            assert.equal(await dialog.second.isChecked(), true);
            await dialog.edition.check();
            await dialog.vinyl.check();
            await dialog.save();
            assert.deepEqual(releasesAndFormats(), [
                [null, '["vinyl"]'],
                [moved.id, '[]'],
                [second.id, '[]'],
            ]);

            // Unticked again, the other Release leaves only the moved one.
            putBack();
            await openPicker(page, base, 'wishlist', moved);
            await dialog.second.check();
            await dialog.move();
            await dialog.second.uncheck();
            await dialog.save();
            assert.deepEqual(releasesAndFormats(), [[moved.id, '[]']]);

            // A wish for the whole Edition, saved before, for any format.
            putBack();
            withDatabase(database, (db) =>
                db
                    .prepare(
                        `insert into wishlist_selections (id, album_id, edition_id, release_id, formats)
                         select ?, album_id, edition_id, null, '[]' from catalog_releases where id = ?`,
                    )
                    .run('40000000-0000-4000-8000-000000000999', moved.id),
            );
            await openPicker(page, base, 'wishlist', moved);
            await dialog.move();
            assert.equal(await dialog.edition.isChecked(), true);
            await dialog.save();
            assert.deepEqual(releasesAndFormats(), [
                [null, '[]'],
                [moved.id, '[]'],
            ]);
            assert.deepEqual(questions, []);
        }),
);

test(
    'a wish ticked for removal is removed while its Edition is switched off',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-draft', async (base, page, database) => {
            const moved = unlistedRelease;
            await withoutCovers(page);
            addSecondRelease(database, moved);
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
            await page
                .getByRole('region', { name: 'Releases', exact: true })
                .getByRole('listitem')
                .filter({ hasText: second.title })
                .getByRole('button', { name: 'In Library: edit collection…' })
                .click();
            const dialog = dialogOf(page, 'library', moved);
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
