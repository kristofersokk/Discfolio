import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';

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
 * the Release, an on button opens the collection dialog.
 */
function listButton(
    page: Page,
    date: string,
    list: 'Library' | 'Wishlist',
    on: boolean,
) {
    return releaseRow(page, date).getByRole('button', {
        name: on
            ? `${list === 'Library' ? 'In' : 'On'} ${list}: edit collection…`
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

/** Wishes for the US CD through the API, before the page loads. */
async function wishForWanted(base: string) {
    const albumReleases = (await (
        await fetch(`${base}/api/albums/${noJacketRequired}/releases`)
    ).json()) as { releases: { id: string; editionId: string }[] };
    const wanted = albumReleases.releases.find(
        (release) => release.id === wantedId,
    );
    assert.ok(wanted);
    const selections = `${base}/api/albums/${noJacketRequired}/selections`;
    const { editions } = (await (await fetch(selections)).json()) as {
        editions: { id: string; kind: string }[];
    };
    const wished = await fetch(selections, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            list: 'wishlist',
            draftEditions: editions,
            selections: [
                {
                    editionId: wanted.editionId,
                    formats: null,
                    releaseIds: [wanted.id],
                },
            ],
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
            // button is a toggle: an on button opens the collection dialog.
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

            // An on button opens the collection dialog at that Release,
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
    'on phones a Release row keeps its collection actions in its menu only',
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
            const ownedRow = releaseRow(page, ownedDate);
            const wantedRow = releaseRow(page, wantedDate);
            const trigger = (row: Locator) =>
                row.getByRole('button', {
                    name: 'Release actions for No Jacket Required',
                });
            const menuItems = async (row: Locator) => {
                await trigger(row).click();
                const items = page.getByRole('menuitem');
                await items.first().waitFor();
                return (await items.allTextContents()).slice(0, 3);
            };
            const expectTriggerFocused = async (row: Locator) => {
                const element = await trigger(row).elementHandle();
                await page.waitForFunction(
                    (expected) => document.activeElement === expected,
                    element,
                );
            };
            await trigger(wantedRow).waitFor();
            await page
                .getByRole('status')
                .filter({ hasText: 'Editions loaded.' })
                .waitFor({ state: 'attached' });
            assert.deepEqual(
                await page
                    .getByRole('region', { name: 'Releases', exact: true })
                    .getByRole('listitem')
                    .getByRole('button', { name: /Library|Wishlist/u })
                    .count(),
                0,
                'no row has Library or Wishlist buttons',
            );

            assert.deepEqual(await menuItems(ownedRow), [
                'Remove from Library',
                'Add to WishlistAlready in your Library',
                'Move to Edition…',
            ]);
            // An owned Release cannot be wished for, and says why.
            const ownedWishItem = page.getByRole('menuitem', {
                name: 'Add to Wishlist',
                exact: true,
            });
            assert.equal(
                await ownedWishItem.getAttribute('aria-disabled'),
                'true',
            );
            assert.equal(
                await description(ownedWishItem),
                'Already in your Library',
            );
            await page.keyboard.press('Escape');

            // Removing Copies opens the collection dialog, which gives the
            // focus back to the menu button.
            await menuItems(ownedRow);
            await page
                .getByRole('menuitem', { name: 'Remove from Library' })
                .click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await dialog.waitFor();
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await expectTriggerFocused(ownedRow);

            // A wish without details is removed directly. The menu button
            // shows a Spinner until it is saved, and keeps the focus.
            const requests = heldRequests();
            let fail = true;
            await page.route('**/selections', async (route) => {
                if (route.request().method() !== 'PATCH')
                    return route.continue();
                await requests.hold();
                return fail
                    ? route.fulfill({
                          status: 500,
                          json: { error: 'The wish is stuck.' },
                      })
                    : route.continue();
            });
            const spinner = trigger(wantedRow).locator('[data-slot="spinner"]');
            const removeWish = async () => {
                assert.deepEqual(await menuItems(wantedRow), [
                    'Add to Library',
                    'Remove from Wishlist',
                    'Move to Edition…',
                ]);
                await page
                    .getByRole('menuitem', { name: 'Remove from Wishlist' })
                    .click();
                await requests.held();
                await spinner.waitFor();
                assert.equal(
                    await trigger(wantedRow).getAttribute('aria-busy'),
                    'true',
                );
                assert.equal(
                    await page
                        .locator('.release-row [aria-busy="true"]')
                        .count(),
                    1,
                    'only the changed Release is pending',
                );
                await expectTriggerFocused(wantedRow);
                requests.releaseNext();
                await spinner.waitFor({ state: 'detached' });
                await expectTriggerFocused(wantedRow);
            };
            // A failure is shown in the row.
            await removeWish();
            assert.match(
                await wantedRow.getByRole('alert').innerText(),
                /The wish is stuck\./u,
            );
            fail = false;
            await removeWish();
            assert.equal(await wantedRow.getByRole('alert').count(), 0);
            assert.deepEqual(await menuItems(wantedRow), [
                'Add to Library',
                'Add to Wishlist',
                'Move to Edition…',
            ]);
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

            // From the collection dialog: choosing a wished Release and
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
