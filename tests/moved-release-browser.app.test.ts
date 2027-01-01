import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { unlistedRelease, unlistedWishedRelease } from '@/demo-mode/fixtures';
import {
    confirmQuestion,
    dismissQuestion,
    question,
} from './support/confirmation.ts';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';

const card = (page: Page, name: string) =>
    page
        .getByRole('region', { name: 'Editions', exact: true })
        .getByRole('article')
        .filter({ has: page.getByRole('heading', { name, exact: true }) });

/** The only Release row of the Album that a Release moved to. */
const releaseRow = (page: Page) =>
    page
        .getByRole('region', { name: 'Releases', exact: true })
        .getByRole('listitem')
        .filter({ has: page.getByRole('heading') });

const strip = (scope: Page | Locator) =>
    scope.locator('[data-slot="release-elsewhere"]');

/** The accessible description of the element, from `aria-describedby`. */
const description = (locator: Locator) =>
    locator.evaluate((element) =>
        (element.getAttribute('aria-describedby') ?? '')
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .trim(),
    );

async function waitForFocus(page: Page, locator: Locator) {
    await page.waitForFunction(
        (element) => document.activeElement === element,
        await locator.elementHandle(),
    );
}

/** No covers: a failed one adds an alert of its own to the row. */
const withoutCovers = (page: Page) =>
    page.route('**/api/releases/*/artwork*', (route) =>
        route.fulfill({ status: 404 }),
    );

type Selections = {
    libraryReleaseIds: string[];
    editions: { name: string; libraryFormats: string[] | null }[];
};
const selectionsUrl = (base: string, album: string) =>
    `${base}/api/albums/${album}/selections`;
async function readSelections(
    base: string,
    album: string,
): Promise<Selections> {
    const response = await fetch(selectionsUrl(base, album));
    assert.equal(response.status, 200);
    return (await response.json()) as Selections;
}

test(
    'the old Album says where the Release of a Copy went, and the new one moves the Copy there from its row',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-browser', async (base, page) => {
            await withoutCovers(page);
            await page.goto(`${base}/albums/${unlistedRelease.albumId}`);
            const group = card(page, 'Standard edition').getByRole('group', {
                name: 'Release moved',
            });
            await group
                .getByText('Your Copy’s Release is now on another Album.', {
                    exact: true,
                })
                .waitFor();
            assert.equal(
                await card(page, 'Unknown edition')
                    .getByRole('group', { name: /moved$/u })
                    .count(),
                0,
            );
            await group
                .getByRole('link', {
                    name: `Go to ${unlistedRelease.movedTo.title}`,
                    exact: true,
                })
                .click();

            const row = releaseRow(page);
            const notice = strip(row);
            await notice.waitFor();
            const reason = 'In your Library under McCartney III';
            assert.equal(await notice.textContent(), `${reason}Move here`);
            assert.match(
                (await notice
                    .getByRole('link', { name: 'McCartney III', exact: true })
                    .getAttribute('href')) ?? '',
                new RegExp(
                    `^/albums/${unlistedRelease.albumId}\\?returnTo=`,
                    'u',
                ),
            );
            for (const list of ['Library', 'Wishlist']) {
                const add = row.getByRole('button', {
                    name: `Add to ${list}`,
                    exact: true,
                });
                assert.equal(await add.isDisabled(), true);
                assert.equal(await description(add), reason);
            }

            // A failed move stays in the row with the strip, to try again.
            const requests = heldRequests();
            let posts = 0;
            await page.route('**/selections', async (route) => {
                if (route.request().method() !== 'POST')
                    return route.continue();
                posts += 1;
                if (posts === 1)
                    return route.fulfill({
                        status: 500,
                        json: { error: 'The Copy is stuck.' },
                    });
                await requests.hold();
                return route.continue();
            });
            const move = notice.getByRole('button', {
                name: 'Move here',
                exact: true,
            });
            await move.click();
            await row
                .getByRole('alert')
                .filter({ hasText: 'The Copy is stuck.' })
                .waitFor();
            await waitForFocus(page, move);

            // A repeated press sends nothing more.
            await move.evaluate((button: HTMLButtonElement) => {
                button.click();
                button.click();
            });
            await move.locator('[data-slot="spinner"]').waitFor();
            assert.equal(await move.isDisabled(), true);
            await requests.held();
            requests.releaseAll();
            await row
                .getByRole('button', { name: 'In Library: edit collection…' })
                .waitFor();
            assert.equal(posts, 2);
            assert.equal(await strip(page).count(), 0);
            assert.equal(await row.getByRole('alert').count(), 0);
            await waitForFocus(
                page,
                row.getByRole('button', { name: /^Release actions for/u }),
            );

            // The Edition that only the Copy kept is gone from the old Album.
            await page.goto(`${base}/albums/${unlistedRelease.albumId}`);
            await card(page, 'Unknown edition').waitFor();
            assert.equal(await card(page, 'Standard edition').count(), 0);
        }),
);

test(
    'the Library dialog moves a Copy at once and keeps its unsaved choices',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-browser', async (base, page) => {
            const { movedTo, id } = unlistedRelease;
            await withoutCovers(page);
            await page.goto(`${base}/albums/${movedTo.id}`);
            await strip(releaseRow(page)).waitFor();
            await page.getByRole('button', { name: 'Album actions' }).click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await dialog
                .getByRole('switch', { name: 'Standard edition' })
                .check();
            const vinyl = dialog.getByRole('checkbox', { name: 'Vinyl/LP' });
            await vinyl.check();
            await dialog
                .getByText('Choose exact Releases', { exact: true })
                .click();
            const choice = dialog.getByRole('checkbox', {
                name: /^McCartney III/u,
            });
            await choice.waitFor();
            assert.equal(await choice.isDisabled(), true);
            assert.equal(await choice.isChecked(), false);
            assert.equal(
                await strip(dialog).textContent(),
                'In your Library under McCartney IIIMove here',
            );

            // The link leaves only after a question about the choices.
            const link = strip(dialog).getByRole('link', {
                name: 'McCartney III',
            });
            await link.click();
            await question(page).waitFor();
            assert.deepEqual(
                await question(page).getByRole('listitem').allTextContents(),
                ['Standard edition: added, Vinyl/LP'],
            );
            await dismissQuestion(page);
            await waitForFocus(page, link);
            assert.equal(new URL(page.url()).pathname, `/albums/${movedTo.id}`);

            // The move is saved, but its answer is lost.
            await page.route('**/selections', async (route) => {
                if (route.request().method() !== 'POST')
                    return route.continue();
                await route.fetch();
                return route.abort();
            });
            await strip(dialog)
                .getByRole('button', { name: 'Move here' })
                .click();
            await strip(dialog).waitFor({ state: 'detached' });
            assert.deepEqual(
                (await readSelections(base, movedTo.id)).libraryReleaseIds,
                [id],
            );
            assert.equal(await choice.isChecked(), true);
            await waitForFocus(page, choice);
            assert.equal(await dialog.getByRole('alert').count(), 0);
            assert.equal(await vinyl.isChecked(), true);

            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'hidden' });
            const saved = await readSelections(base, movedTo.id);
            assert.deepEqual(saved.libraryReleaseIds, [id]);
            assert.deepEqual(
                saved.editions.map(({ libraryFormats }) => libraryFormats),
                [['vinyl']],
            );
        }),
);

test(
    'a link in the dialog leaves once the unsaved choices may be discarded',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-browser', async (base, page) => {
            const { movedTo, albumId } = unlistedRelease;
            await withoutCovers(page);
            await page.goto(`${base}/albums/${movedTo.id}`);
            await strip(releaseRow(page)).waitFor();
            await page.getByRole('button', { name: 'Album actions' }).click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await dialog
                .getByRole('switch', { name: 'Standard edition' })
                .check();
            await dialog
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await strip(dialog)
                .getByRole('link', { name: 'McCartney III' })
                .click();
            await confirmQuestion(page);
            await page.waitForURL(
                (url) => url.pathname === `/albums/${albumId}`,
            );
        }),
);

test(
    'on phones a moved Release cannot be added from its row, and a wish that is gone is not moved',
    { timeout: 180_000 },
    () =>
        withDemoApp('moved-release-browser', async (base, page) => {
            const { movedTo, albumId, id } = unlistedWishedRelease;
            await withoutCovers(page);
            await page.setViewportSize({ width: 390, height: 844 });
            await page.goto(`${base}/albums/${movedTo.id}`);
            const row = releaseRow(page);
            await strip(row).waitFor();
            const add = (list: string) =>
                row.getByRole('button', {
                    name: `Add to ${list}`,
                    exact: true,
                });
            for (const list of ['Library', 'Wishlist']) {
                assert.equal(await add(list).isDisabled(), true);
                assert.equal(
                    await description(add(list)),
                    'On your Wishlist under Ten',
                );
            }
            // The strip is inside the row, below its buttons, at any width.
            for (const [width, textSize] of [
                [1280, 16],
                [1024, 16],
                [768, 16],
                [481, 16],
                [390, 16],
                [320, 16],
                [1280, 32],
                [390, 32],
                [320, 32],
            ] as const) {
                await page.setViewportSize({ width, height: 844 });
                await page.evaluate((size) => {
                    document.documentElement.style.fontSize = `${size}px`;
                }, textSize);
                const boxes = await row.evaluate((element) => {
                    const edges = (selector: string) => {
                        const { left, right, top, bottom } = [
                            ...element.querySelectorAll(selector),
                        ]
                            .findLast((match) => match.checkVisibility())!
                            .getBoundingClientRect();
                        return { left, right, top, bottom };
                    };
                    const { left, right } = element.getBoundingClientRect();
                    return {
                        row: { left, right },
                        strip: edges('[data-slot="release-elsewhere"]'),
                        chips: edges('ul'),
                        wishlist: edges('[aria-label="Add to Wishlist"]'),
                        move: edges('[data-slot="release-elsewhere"] button'),
                    };
                });
                const where = `${width}, ${textSize}px text: ${JSON.stringify(boxes)}`;
                assert.ok(boxes.strip.top >= boxes.chips.bottom, where);
                assert.ok(boxes.strip.top >= boxes.wishlist.bottom, where);
                assert.ok(boxes.strip.left > boxes.row.left, where);
                assert.ok(boxes.strip.right < boxes.row.right, where);
                assert.ok(boxes.move.right <= boxes.strip.right, where);
                assert.ok(boxes.move.bottom <= boxes.strip.bottom, where);
                assert.ok(
                    Math.abs(boxes.strip.left - boxes.chips.left) <= 1,
                    where,
                );
            }
            await page.setViewportSize({ width: 390, height: 844 });
            await page.evaluate(() => {
                document.documentElement.style.fontSize = '';
            });

            const removed = await fetch(`${base}/api/albums/${albumId}/wish`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    target: { type: 'release', releaseId: id },
                }),
            });
            assert.equal(removed.status, 200);
            await strip(row).getByRole('button', { name: 'Move here' }).click();
            await row
                .getByRole('alert')
                .filter({ hasText: /no longer in your Library/u })
                .waitFor();
            assert.equal(await strip(row).count(), 0);
            await waitForFocus(
                page,
                row.getByRole('button', { name: 'Release actions for Ten' }),
            );
            assert.equal(await add('Library').isDisabled(), false);
        }),
);
