import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';

const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
/** The 1985 CDs of Europe and the United States, in the Expanded edition. */
const europeanCd = '5302ea74-3f29-31ea-88f8-e3e47eb7b510';
const americanCd = '0136fad2-4d60-34c2-8fb6-f576cd5f9a18';
const expanded = 'Expanded edition (+1 track)';
const kept = 'Kept: the Album’s details and your Edition corrections.';

type Selections = {
    libraryReleaseIds: string[];
    entries: { id: string }[];
    editions: {
        id: string;
        kind: string;
        name: string;
        libraryFormats: string[] | null;
        libraryCount: number;
        copies: { id: string }[];
    }[];
};

const selectionsUrl = (base: string) =>
    `${base}/api/albums/${noJacketRequired}/selections`;

async function readSelections(base: string): Promise<Selections> {
    return (await fetch(selectionsUrl(base))).json();
}

/** The Copies: Deluxe on vinyl, Expanded as CD and as the two exact CDs. */
async function saveCopies(base: string) {
    const { editions, entries, libraryReleaseIds } = await readSelections(base);
    const idOf = (name: string) => {
        const edition = editions.find((item) => item.name === name);
        assert.ok(edition, name);
        return edition.id;
    };
    const chosen = [europeanCd, americanCd];
    const response = await fetch(selectionsUrl(base), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            list: 'library',
            madeFrom: {
                editions: editions.map(({ id, kind }) => ({ id, kind })),
                entryIds: entries.map(({ id }) => id),
            },
            confirmedCopyIds: editions.flatMap(({ copies }) =>
                copies.map(({ id }) => id),
            ),
            removeReleaseIds: libraryReleaseIds.filter(
                (id) => !chosen.includes(id),
            ),
            selections: [
                { editionId: idOf('Deluxe edition'), formats: ['vinyl'] },
                {
                    editionId: idOf(expanded),
                    formats: ['cd'],
                    releaseIds: chosen,
                },
            ],
        }),
    });
    assert.equal(response.status, 200, await response.text());
}

/** Opens the Album's page with the Copies and notes each change it sends. */
async function openAlbum(base: string, page: Page) {
    await saveCopies(base);
    const changes: string[] = [];
    page.on('request', (request) => {
        if (request.url().endsWith('/selections') && request.method() !== 'GET')
            changes.push(request.method());
    });
    page.on('dialog', (dialog) => {
        changes.push(`browser ${dialog.type()}`);
        void dialog.dismiss();
    });
    // Without a cover, so that it offers no Retry.
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    await page.goto(`${base}/albums/${noJacketRequired}`);
    return changes;
}

async function waitForFocus(page: Page, locator: Locator) {
    await page.waitForFunction(
        (expected) => document.activeElement === expected,
        await locator.elementHandle(),
    );
}

const button = (within: Page | Locator, name: string) =>
    within.getByRole('button', { name, exact: true });

async function assertAsks(
    page: Page,
    question: Locator,
    expected: { rows: string[]; note: string; cancel: string; confirm: string },
) {
    await question.waitFor();
    assert.deepEqual(
        await question.getByRole('listitem').allTextContents(),
        expected.rows,
    );
    await question.getByText('No Jacket Required', { exact: true }).waitFor();
    await question.getByText(expected.note, { exact: true }).waitFor();
    assert.deepEqual(await question.getByRole('button').allTextContents(), [
        expected.cancel,
        expected.confirm,
    ]);
    await waitForFocus(page, button(question, expected.cancel));
}

test(
    'removing Copies names what goes, and Cancel and Escape change nothing',
    { timeout: 180_000 },
    () =>
        withDemoApp('confirmation-dialog', async (base, page) => {
            const changes = await openAlbum(base, page);
            const question = page.getByRole('alertdialog', {
                name: 'Remove from Library',
            });
            const before = await readSelections(base);

            const removeAlbum = button(page, 'In Library: remove Album');
            await removeAlbum.click();
            await assertAsks(page, question, {
                rows: [
                    'Deluxe edition · 1 Copy: Vinyl/LP',
                    `${expanded} · 3 Copies: CD`,
                ],
                note: kept,
                cancel: 'Cancel',
                confirm: 'Remove 4 Copies',
            });
            await button(question, 'Cancel').click();
            await question.waitFor({ state: 'detached' });
            await waitForFocus(page, removeAlbum);

            const removeEdition = button(
                page,
                'Remove Deluxe edition from Library',
            );
            await removeEdition.focus();
            await page.keyboard.press('Enter');
            await assertAsks(page, question, {
                rows: ['Deluxe edition · 1 Copy: Vinyl/LP'],
                note: kept,
                cancel: 'Cancel',
                confirm: 'Remove 1 Copy',
            });
            await page.keyboard.press('Escape');
            await question.waitFor({ state: 'detached' });
            await waitForFocus(page, removeEdition);
            assert.deepEqual(changes, []);
            assert.deepEqual(await readSelections(base), before);

            await removeEdition.click();
            await button(question, 'Remove 1 Copy').click();
            await page
                .getByText('Deluxe edition removed from Library.')
                .waitFor();
            await waitForFocus(
                page,
                button(page, 'Add Deluxe edition to Library'),
            );
            assert.deepEqual(changes, ['DELETE']);
            assert.deepEqual(
                (await readSelections(base)).editions.map(
                    ({ name, libraryCount }) => [name, libraryCount],
                ),
                before.editions.map(({ name, libraryCount }) => [
                    name,
                    name === 'Deluxe edition' ? 0 : libraryCount,
                ]),
            );
        }),
);

test(
    'the Library dialog asks once before a save that removes Copies, and before edits are discarded',
    { timeout: 180_000 },
    () =>
        withDemoApp('confirmation-dialog', async (base, page) => {
            const changes = await openAlbum(base, page);
            const actions = button(page, 'Album actions');
            const library = page.getByRole('dialog', {
                name: 'Library Editions',
                // Hidden from assistive technology while the question is open.
                includeHidden: true,
            });
            const openLibrary = async () => {
                await actions.click();
                await page
                    .getByRole('menuitem', { name: 'Manage Library' })
                    .click();
                await library.waitFor();
            };
            const group = library.getByRole('group', {
                name: expanded,
                includeHidden: true,
            });
            const deluxe = library.getByRole('switch', {
                name: 'Deluxe edition',
                includeHidden: true,
            });
            const release = group.getByRole('checkbox', {
                name: /Apr 1985$/u,
                includeHidden: true,
            });
            const save = button(library, 'Save selections');
            const removal = page.getByRole('alertdialog', {
                name: 'Remove from Library',
            });
            const discard = page.getByRole('alertdialog', {
                name: 'Discard unsaved changes',
            });

            await openLibrary();
            await deluxe.uncheck();
            await group
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await release.uncheck();
            await save.click();
            const asked = {
                rows: [
                    'Deluxe edition · 1 Copy: Vinyl/LP',
                    `${expanded} · Apr 1985 · United States · CD`,
                ],
                note: kept,
                cancel: 'Cancel',
                confirm: 'Remove 2 Copies',
            };
            await assertAsks(page, removal, asked);
            // Escape answers the question only.
            await page.keyboard.press('Escape');
            await removal.waitFor({ state: 'detached' });
            await waitForFocus(page, save);
            assert.equal(await library.isVisible(), true);
            assert.equal(await deluxe.isChecked(), false);
            assert.equal(await release.isChecked(), false);

            const close = button(library, 'Close');
            await close.click();
            await assertAsks(page, discard, {
                rows: [
                    'Deluxe edition: removed',
                    `${expanded} · Apr 1985 · United States · CD: removed`,
                ],
                note: 'These choices have not been saved.',
                cancel: 'Keep editing',
                confirm: 'Discard changes',
            });
            // A press outside answers neither question.
            await page.mouse.click(5, 5);
            assert.equal(await discard.isVisible(), true);
            await button(discard, 'Keep editing').click();
            await discard.waitFor({ state: 'detached' });
            await waitForFocus(page, close);
            assert.equal(await deluxe.isChecked(), false);
            assert.equal(await release.isChecked(), false);

            await close.click();
            await button(discard, 'Discard changes').click();
            await library.waitFor({ state: 'detached' });
            await waitForFocus(page, actions);
            assert.deepEqual(changes, []);

            // Choices that are back as they were are not asked about.
            await openLibrary();
            assert.equal(await deluxe.isChecked(), true);
            const cd = group.getByRole('checkbox', { name: 'CD', exact: true });
            await cd.uncheck();
            await cd.check();
            await close.click();
            await library.waitFor({ state: 'detached' });

            await openLibrary();
            await deluxe.uncheck();
            await group
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await release.uncheck();
            await save.click();
            await assertAsks(page, removal, asked);
            await button(removal, 'Remove 2 Copies').click();
            await library.waitFor({ state: 'detached' });
            await waitForFocus(page, actions);
            assert.deepEqual(changes, ['PUT']);
            const saved = await readSelections(base);
            assert.deepEqual(saved.libraryReleaseIds, [europeanCd]);
            assert.deepEqual(
                saved.editions
                    .filter(({ libraryFormats }) => libraryFormats)
                    .map(({ name }) => name),
                [expanded],
            );
        }),
);
