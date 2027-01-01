import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { confirmQuestion } from './support/confirmation.ts';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';
import { nextFrames } from './support/next-frames.ts';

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

/**
 * The row's button for a list, named for what it does: an off button adds
 * the Release, an on heart removes its wish, and an on Library button opens
 * the Library dialog.
 */
function listButton(
    page: Page,
    date: string,
    list: 'Library' | 'Wishlist',
    on: boolean,
) {
    return releaseRow(page, date).getByRole('button', {
        name: on
            ? list === 'Library'
                ? 'In Library: edit collection…'
                : 'On Wishlist: remove wish'
            : `Add to ${list}`,
        exact: true,
    });
}

/** Waits until the row's button for a list is on or off. */
async function expectPressed(
    page: Page,
    date: string,
    list: 'Library' | 'Wishlist',
    on: boolean,
) {
    await listButton(page, date, list, on).waitFor();
}

/** The accessible description of the element, from `aria-describedby`. */
function description(locator: Locator) {
    return locator.evaluate((element) =>
        (element.getAttribute('aria-describedby') ?? '')
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .trim(),
    );
}

/** Waits until the element has the focus. */
async function waitForFocus(page: Page, locator: Locator) {
    await page.waitForFunction(
        (expected) => document.activeElement === expected,
        await locator.elementHandle(),
    );
}

/** Wishes for the US CD through the API, before the page loads. */
async function wishForWanted(base: string) {
    const wished = await fetch(`${base}/api/albums/${noJacketRequired}/wish`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            target: { type: 'release', releaseId: wantedId },
        }),
    });
    assert.equal(wished.status, 200, await wished.text());
}

test(
    'Release rows show and change Library and Wishlist membership',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-row-actions-browser', async (base, page) => {
            // Wish for the US CD, so the list starts with one owned and one
            // wanted Release.
            await wishForWanted(base);

            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${noJacketRequired}`);

            // Desktop: every row has both buttons, on for its lists. No
            // button is a toggle: the names say what a press does.
            await expectPressed(page, ownedDate, 'Library', true);
            await expectPressed(page, ownedDate, 'Wishlist', false);
            await expectPressed(page, wantedDate, 'Library', false);
            await expectPressed(page, wantedDate, 'Wishlist', true);
            await expectPressed(page, otherDate, 'Library', false);
            await expectPressed(page, otherDate, 'Wishlist', false);
            assert.equal(
                await releaseRow(page, ownedDate)
                    .locator('[aria-pressed]')
                    .count(),
                0,
            );

            // An owned Release cannot be wished for, and says why.
            const ownedWish = listButton(page, ownedDate, 'Wishlist', false);
            assert.equal(await ownedWish.isDisabled(), true);
            assert.equal(
                await description(ownedWish),
                'Already in your Library',
            );

            // The on state is not shown by colour alone: both icons are
            // filled when on and outlined when off.
            assert.equal(
                await listButton(page, ownedDate, 'Library', true)
                    .locator(
                        '[data-slot="collection-icon"][data-filled="true"]',
                    )
                    .count(),
                1,
            );
            assert.equal(
                await listButton(page, otherDate, 'Library', false)
                    .locator(
                        '[data-slot="collection-icon"][data-filled="false"]',
                    )
                    .count(),
                1,
            );

            // Adding from the row shows a spinner until it is saved.
            let release = () => {};
            const held = new Promise<void>((resolve) => {
                release = resolve;
            });
            await page.route('**/selections', async (route) => {
                if (route.request().method() === 'PATCH') await held;
                await route.continue();
            });
            const add = releaseRow(page, otherDate).getByRole('button', {
                name: /Library/u,
            });
            await add.click();
            await add.locator('[data-slot="spinner"]').waitFor();
            assert.equal(await add.isDisabled(), true);
            release();
            await expectPressed(page, otherDate, 'Library', true);
            assert.equal(await add.isDisabled(), false);
            await page.unroute('**/selections');

            // An on Library button opens the Library dialog at that Release,
            // where removing it is a deliberate step.
            const owned = listButton(page, ownedDate, 'Library', true);
            await owned.click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await dialog.waitFor();
            const ownedChoice = dialog.getByRole('checkbox', {
                name: /Already saved.*1985$/u,
            });
            await ownedChoice.waitFor();
            assert.equal(await ownedChoice.isChecked(), true);
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await expectPressed(page, ownedDate, 'Library', true);
            await page.waitForFunction(
                () => document.activeElement?.textContent === 'In Library',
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
        }),
);

test(
    'on phones a Release row has its collection actions as icon buttons, and not in its menu',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-row-actions-browser', async (base, page) => {
            await wishForWanted(base);
            // No covers: a failed one adds an alert of its own to the row.
            await page.route('**/api/releases/*/artwork*', (route) =>
                route.fulfill({ status: 404 }),
            );
            await page.setViewportSize({ width: 390, height: 844 });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const focused = (locator: Locator) => waitForFocus(page, locator);
            const menu = releaseRow(page, otherDate).getByRole('button', {
                name: 'Release actions for No Jacket Required',
            });

            // The names and states of the wide buttons, with a tooltip for
            // the missing text.
            await expectPressed(page, ownedDate, 'Library', true);
            await expectPressed(page, wantedDate, 'Library', false);
            await expectPressed(page, wantedDate, 'Wishlist', true);
            const add = listButton(page, otherDate, 'Library', false);
            const wish = listButton(page, otherDate, 'Wishlist', false);
            assert.equal(await add.innerText(), '');
            assert.equal(await add.getAttribute('title'), 'Add to Library');
            assert.equal(await wish.getAttribute('title'), 'Add to Wishlist');
            const ownedWish = listButton(page, ownedDate, 'Wishlist', false);
            assert.equal(await ownedWish.isDisabled(), true);
            assert.equal(
                await ownedWish.getAttribute('title'),
                'Already in your Library',
            );
            assert.equal(
                await description(ownedWish),
                'Already in your Library',
            );

            // The menu has other actions only.
            await menu.click();
            const items = page.getByRole('menuitem');
            await items.first().waitFor();
            assert.deepEqual(await items.allTextContents(), [
                'Move to Edition…',
                'View metadata',
                'View in MusicBrainz',
            ]);
            await page.keyboard.press('Escape');
            await items.first().waitFor({ state: 'detached' });

            // The keyboard follows the order seen: the menu is first here,
            // and last in a wide row.
            await focused(menu);
            await page.keyboard.press('Tab');
            await focused(add);
            await page.keyboard.press('Tab');
            await focused(wish);
            await page.setViewportSize({ width: 1280, height: 900 });
            await add.filter({ hasText: 'Library' }).focus();
            await page.keyboard.press('Tab');
            await focused(wish);
            await page.keyboard.press('Tab');
            await focused(menu);
            await page.setViewportSize({ width: 390, height: 844 });

            // An on Library button opens the Library dialog, which gives it
            // the focus back.
            const owned = listButton(page, ownedDate, 'Library', true);
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await owned.click();
            await dialog.waitFor();
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await focused(owned);
            // A button that a new width hid meanwhile cannot have it.
            await owned.click();
            await dialog.waitFor();
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await focused(
                page
                    .getByRole('region', { name: 'Editions', exact: true })
                    .getByRole('heading', { name: 'Editions', exact: true }),
            );
            await page.setViewportSize({ width: 390, height: 844 });

            // A pressed button shows a Spinner until it is saved, and a
            // failure is shown in the row.
            const requests = heldRequests();
            let fail = true;
            await page.route('**/wish', async (route) => {
                await requests.hold();
                return fail
                    ? route.fulfill({
                          status: 500,
                          json: { error: 'The wish is stuck.' },
                      })
                    : route.continue();
            });
            const alert = releaseRow(page, otherDate).getByRole('alert');
            const pressWish = async (on: boolean) => {
                const heart = listButton(page, otherDate, 'Wishlist', on);
                await heart.click();
                await requests.held();
                await heart.locator('[data-slot="spinner"]').waitFor();
                assert.equal(
                    await page
                        .locator('.release-row [data-slot="spinner"]')
                        .filter({ visible: true })
                        .count(),
                    1,
                    'only the changed Release is pending',
                );
                requests.releaseNext();
            };
            await pressWish(false);
            await alert.filter({ hasText: 'The wish is stuck.' }).waitFor();
            fail = false;
            await pressWish(false);
            await expectPressed(page, otherDate, 'Wishlist', true);
            assert.equal(await alert.count(), 0);

            // A second press removes the wish, without a dialog.
            fail = true;
            await pressWish(true);
            await alert.filter({ hasText: 'The wish is stuck.' }).waitFor();
            await expectPressed(page, otherDate, 'Wishlist', true);
            fail = false;
            await pressWish(true);
            await expectPressed(page, otherDate, 'Wishlist', false);
            assert.equal(await alert.count(), 0);
            assert.equal(await page.getByRole('dialog').count(), 0);
            assert.equal(await page.getByRole('alertdialog').count(), 0);
        }),
);

for (const [layout, width] of [
    ['wide', 1280],
    ['narrow', 390],
] as const)
    test(
        `adding a Release from its ${layout} row, and removing its wish, keeps the focus on the button`,
        { timeout: 180_000 },
        () =>
            withDemoApp('release-row-actions-browser', async (base, page) => {
                await page.setViewportSize({ width, height: 844 });
                await page.goto(`${base}/albums/${noJacketRequired}`);
                const requests = heldRequests();
                let fail = true;
                await page.route(/\/(selections|wish)$/u, async (route) => {
                    if (route.request().method() === 'GET')
                        return route.continue();
                    await requests.hold();
                    return fail
                        ? route.fulfill({
                              status: 500,
                              json: { error: 'The change is stuck.' },
                          })
                        : route.continue();
                });
                const row = releaseRow(page, otherDate);
                const alert = row.getByRole('alert').filter({
                    hasText: 'The change is stuck.',
                });
                const library = listButton(page, otherDate, 'Library', false);
                const wish = listButton(page, otherDate, 'Wishlist', false);
                /** Presses the button, which keeps the focus while pending. */
                const press = async (button: Locator) => {
                    await button.focus();
                    await page.keyboard.press('Enter');
                    await requests.held();
                    await button.locator('[data-slot="spinner"]').waitFor();
                    await nextFrames(page);
                    await waitForFocus(page, button);
                };

                // It keeps it after a failure, without scrolling to the button.
                await press(wish);
                await page.evaluate(() => window.scrollTo(0, 0));
                requests.releaseNext();
                await alert.waitFor();
                await waitForFocus(page, wish);
                assert.equal(await page.evaluate(() => window.scrollY), 0);

                // Someone who has moved on keeps their place.
                await press(wish);
                const menu = row.getByRole('button', {
                    name: 'Release actions for No Jacket Required',
                });
                await menu.focus();
                requests.releaseNext();
                await alert.waitFor();
                await wish
                    .locator('[data-slot="spinner"]')
                    .waitFor({ state: 'hidden' });
                await waitForFocus(page, menu);

                // After a success too, when the button is on.
                fail = false;
                await press(wish);
                requests.releaseNext();
                await expectPressed(page, otherDate, 'Wishlist', true);
                const wished = listButton(page, otherDate, 'Wishlist', true);
                await waitForFocus(page, wished);
                await press(wished);
                requests.releaseNext();
                await expectPressed(page, otherDate, 'Wishlist', false);
                await waitForFocus(page, wish);
                await press(library);
                requests.releaseNext();
                await expectPressed(page, otherDate, 'Library', true);
                await waitForFocus(
                    page,
                    listButton(page, otherDate, 'Library', true),
                );
            }),
    );

test(
    'removing the Album from a list keeps the focus, or moves it to the error',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-row-actions-browser', async (base, page) => {
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const requests = heldRequests();
            let fail = true;
            await page.route('**/selections', async (route) => {
                if (route.request().method() !== 'DELETE')
                    return route.continue();
                await requests.hold();
                return fail
                    ? route.fulfill({
                          status: 500,
                          json: { error: 'The removal is stuck.' },
                      })
                    : route.continue();
            });
            const remove = page.getByRole('button', {
                name: 'In Library: remove Album',
            });
            const press = async () => {
                await remove.focus();
                await page.keyboard.press('Enter');
                await confirmQuestion(page);
                await requests.held();
                await remove.locator('[data-slot="spinner"]').waitFor();
                await nextFrames(page);
                await waitForFocus(page, remove);
                requests.releaseNext();
            };

            // The error switches the button off until a Retry.
            await press();
            const status = page.getByRole('group', {
                name: 'Edition selections status',
            });
            await status.getByText('The removal is stuck.').waitFor();
            assert.equal(await remove.isDisabled(), true);
            await waitForFocus(page, status);
            await page.keyboard.press('Tab');
            await page.keyboard.press('Enter');
            await status
                .getByText('The removal is stuck.')
                .waitFor({ state: 'detached' });

            fail = false;
            await press();
            const add = page.getByRole('button', {
                name: 'Add Album to Library',
            });
            await add.waitFor();
            await waitForFocus(page, add);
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
        withDemoApp('release-row-actions-browser', async (base, page) => {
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
            await listButton(page, wantedDate, 'Library', false).click();
            await expectPressed(page, wantedDate, 'Library', true);
            await expectPressed(page, wantedDate, 'Wishlist', false);
            await page.waitForFunction(
                (expected) =>
                    document
                        .querySelector('#navigation-wishlist-count-description')
                        ?.textContent?.startsWith(`${expected} `),
                wishedAlbums - 1,
            );

            // From the Library dialog: choosing a wished Release and
            // saving leaves it in the Library only.
            await listButton(page, digitalDate, 'Wishlist', false).click();
            await expectPressed(page, digitalDate, 'Wishlist', true);
            await listButton(page, ownedDate, 'Library', true).click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await dialog.waitFor();
            const digitalChoice = dialog.getByRole('checkbox', {
                name: /(January )?2011$/u,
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

test(
    "a Release's heart removes the Album's last entry at once",
    { timeout: 180_000 },
    () =>
        withDemoApp('release-row-actions-browser', async (base, page) => {
            const url = `${base}/api/albums/${noJacketRequired}/selections`;
            const { editions } = (await (await fetch(url)).json()) as {
                editions: { copies: { id: string }[] }[];
            };
            const response = await fetch(url, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    list: 'library',
                    confirmedCopyIds: editions.flatMap(({ copies }) =>
                        copies.map(({ id }) => id),
                    ),
                }),
            });
            assert.equal(response.status, 200, await response.text());
            await wishForWanted(base);
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const albumHeart = page.getByRole('button', {
                name: 'Add Album to Wishlist',
                exact: true,
            });
            await albumHeart.waitFor();
            await page
                .locator('[data-slot="wish-count"]')
                .first()
                .getByText('1', { exact: true })
                .waitFor();
            await listButton(page, wantedDate, 'Wishlist', true).click();
            await expectPressed(page, wantedDate, 'Wishlist', false);
            assert.equal(await page.getByRole('dialog').count(), 0);
            assert.equal(await page.getByRole('alertdialog').count(), 0);
            await page
                .getByRole('status')
                .getByText('No Jacket Required removed from Wishlist.')
                .waitFor();
            await waitForFocus(
                page,
                listButton(page, wantedDate, 'Wishlist', false),
            );
            assert.equal(
                await page.locator('[data-slot="wish-count"]').count(),
                0,
            );
            const saved = await (
                await fetch(`${base}/api/albums/${noJacketRequired}/selections`)
            ).json();
            assert.deepEqual(
                [saved.hasLibrary, saved.hasWishlist],
                [false, false],
            );
        }),
);
