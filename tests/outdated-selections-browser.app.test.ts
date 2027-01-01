import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { confirmQuestion, question } from './support/confirmation.ts';
import { withDemoApp } from './support/demo-app.ts';
import { readUntil } from './support/read-until.ts';

// No Jacket Required and its 1985 US CD, of the Expanded edition.
const albumId = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const title = 'No Jacket Required';
const usCd = '0136fad2-4d60-34c2-8fb6-f576cd5f9a18';
const usCdDate = '1985-04-17';
const standard = 'Standard edition';

const changed =
    /^The Copies or wishes of this Album have changed.*choose again/u;

/**
 * Changes the Album as another tab would, without the page knowing. A Copy is
 * of the Standard edition in a Format, or names the US CD.
 */
function otherTab(path: string) {
    const run = <T>(work: (db: DatabaseSync) => T): T => {
        const db = new DatabaseSync(path);
        try {
            db.exec('pragma busy_timeout = 5000');
            return work(db);
        } finally {
            db.close();
        }
    };
    const removeCopies = () =>
        run((db) =>
            db.prepare('delete from copies where album_id = ?').run(albumId),
        );
    const addCopies = (...copies: string[]) =>
        run((db) => {
            for (const copy of copies)
                if (copy === usCd)
                    db.prepare(
                        `insert into copies (id, album_id, edition_id, release_id)
                         select ?, album_id, edition_id, id from catalog_releases where id = ?`,
                    ).run(randomUUID(), usCd);
                else
                    db.prepare(
                        `insert into copies (id, album_id, edition_id, format)
                         select ?, album_id, id, ? from editions where album_id = ? and kind = 'standard'`,
                    ).run(randomUUID(), copy, albumId);
        });
    return {
        addCopies,
        removeCopies,
        /** Leaves the Album with only these Copies. */
        setCopies(...copies: string[]) {
            removeCopies();
            addCopies(...copies);
        },
        wishForUsCd: () =>
            run((db) =>
                db
                    .prepare(
                        `insert into wishlist_selections (id, album_id, edition_id, release_id, formats)
                         select ?, album_id, edition_id, id, '[]' from catalog_releases where id = ?`,
                    )
                    .run(randomUUID(), usCd),
            ),
        /** The Format or Release of each saved Copy, and the wished Releases. */
        saved: () =>
            run((db) => ({
                copies: db
                    .prepare(
                        `select coalesce(format, release_id) as copy from copies
                         where album_id = ? order by copy`,
                    )
                    .all(albumId)
                    .map(({ copy }) => copy),
                wishes: db
                    .prepare(
                        'select release_id as release from wishlist_selections where album_id = ?',
                    )
                    .all(albumId)
                    .map(({ release }) => release),
            })),
    };
}

const libraryDialog = (page: Page) =>
    page.getByRole('dialog', { name: 'Library Editions' });
const save = (page: Page) =>
    libraryDialog(page)
        .getByRole('button', { name: 'Save selections' })
        .click();

const inLibrary = (page: Page) =>
    page.getByRole('button', {
        name: 'In Library: remove Album',
        exact: true,
    });

async function openPage(page: Page, base: string) {
    await page.goto(`${base}/albums/${albumId}`);
    await inLibrary(page).waitFor();
}

/** Opens the Library dialog from the row of the US CD, which is owned. */
async function openFromRow(page: Page) {
    await page
        .getByRole('region', { name: 'Releases', exact: true })
        .getByRole('listitem')
        .filter({ has: page.locator(`time[datetime="${usCdDate}"]`) })
        .getByRole('button', {
            name: 'In Library: edit collection…',
            exact: true,
        })
        .click();
    const choice = libraryDialog(page).locator('.release-pick input:checked');
    await choice.waitFor();
    return choice;
}

/** Waits for the alert in `place` that says the Copies or wishes changed. */
const saysChanged = (place: Locator) =>
    place.getByRole('alert').filter({ hasText: changed }).waitFor();

test(
    'the Library dialog never undoes what another tab changed',
    { timeout: 180_000 },
    () =>
        withDemoApp('outdated-selections', async (base, page, database) => {
            const other = otherTab(database);
            const dialog = libraryDialog(page);
            const format = (name: string) =>
                dialog
                    .getByRole('group', { name: standard, exact: true })
                    .getByRole('checkbox', { name, exact: true });

            // A Copy that the page does not know of is not removed.
            other.setCopies('cd');
            await openPage(page, base);
            other.addCopies('digital');
            await page.getByRole('button', { name: 'Album actions' }).click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            await format('Vinyl/LP').check();
            await save(page);
            await saysChanged(dialog);
            assert.deepEqual(other.saved().copies, ['cd', 'digital']);
            assert.equal(await format('Digital').isChecked(), true);
            assert.equal(await format('Vinyl/LP').isChecked(), false);
            await format('Vinyl/LP').check();
            await save(page);
            await dialog.waitFor({ state: 'hidden' });
            assert.deepEqual(other.saved().copies, ['cd', 'digital', 'vinyl']);

            // Removing the wish for a Release adds no Copy of it.
            other.setCopies(usCd, 'cd');
            other.wishForUsCd();
            await openPage(page, base);
            await openFromRow(page);
            const removeWish = dialog.getByRole('checkbox', {
                name: `Remove ${title} from Wishlist`,
            });
            await removeWish.check();
            other.setCopies('cd');
            await save(page);
            await saysChanged(dialog);
            assert.deepEqual(other.saved(), { copies: ['cd'], wishes: [usCd] });
            assert.equal(await removeWish.count(), 0);

            // A deselected Release keeps a Copy that the question did not count.
            other.setCopies(usCd);
            await openPage(page, base);
            const choice = await openFromRow(page);
            await choice.uncheck();
            other.addCopies(usCd);
            await save(page);
            await question(page)
                .getByRole('button', { name: 'Remove 1 Copy', exact: true })
                .waitFor();
            await confirmQuestion(page);
            await saysChanged(dialog);
            assert.deepEqual(other.saved().copies, [usCd, usCd]);
        }),
);

test(
    '"In Library" removes only the Copies that its question named',
    { timeout: 180_000 },
    () =>
        withDemoApp('outdated-selections', async (base, page, database) => {
            const other = otherTab(database);
            const editions = page.getByRole('region', {
                name: 'Editions',
                exact: true,
            });
            for (const button of [
                inLibrary(page),
                page.getByRole('button', {
                    name: `Remove ${standard} from Library`,
                    exact: true,
                }),
            ]) {
                other.setCopies('cd');
                await openPage(page, base);
                other.addCopies('digital', 'vinyl');
                await button.click();
                await question(page)
                    .getByRole('button', { name: 'Remove 1 Copy', exact: true })
                    .waitFor();
                await confirmQuestion(page);
                await saysChanged(editions);
                assert.deepEqual(other.saved().copies, [
                    'cd',
                    'digital',
                    'vinyl',
                ]);
                assert.equal(
                    await readUntil(
                        () =>
                            button.evaluate(
                                (element) => element === document.activeElement,
                            ),
                        Boolean,
                    ),
                    true,
                );

                // The next question names all of them.
                await button.click();
                await question(page)
                    .getByRole('button', {
                        name: 'Remove 3 Copies',
                        exact: true,
                    })
                    .waitFor();
                await confirmQuestion(page);
                await button.waitFor({ state: 'detached' });
                assert.deepEqual(other.saved().copies, []);
                assert.equal(
                    await editions
                        .getByRole('alert')
                        .filter({ hasText: changed })
                        .count(),
                    0,
                );
            }
        }),
);
