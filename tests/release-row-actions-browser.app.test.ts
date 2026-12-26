import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';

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

            // Phones: icon-only buttons beside the menu, and the menu's items.
            await page.setViewportSize({ width: 390, height: 844 });
            await page.waitForFunction(
                () => document.documentElement.clientWidth <= 390,
            );
            const ownedRow = releaseRow(page, ownedDate);
            const wantedRow = releaseRow(page, wantedDate);
            await listButton(page, ownedDate, 'Library', true).waitFor();
            await listButton(page, wantedDate, 'Wishlist', true).waitFor();
            // Icon-only: the name is there, the visible label is not, and each
            // is a 32 px square.
            for (const button of [
                listButton(page, ownedDate, 'Library', true),
                listButton(page, wantedDate, 'Wishlist', true),
            ]) {
                assert.equal((await button.innerText()).trim(), '');
                const box = await button.boundingBox();
                assert.ok(box);
                assert.deepEqual([box.width, box.height], [32, 32]);
            }
            assert.equal(
                await ownedRow
                    .getByRole('button', { name: /^On Wishlist/u })
                    .count(),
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
            await listButton(page, wantedDate, 'Wishlist', false).waitFor();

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

            // Removing Copies opens the collection dialog.
            await menuItems(ownedRow);
            await page
                .getByRole('menuitem', { name: 'Remove from Library' })
                .click();
            await dialog.waitFor();
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await listButton(page, ownedDate, 'Library', true).waitFor();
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
