import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { unlistedRelease } from '@/demo-mode/fixtures';
import { withDemoApp } from './support/demo-app.ts';
import {
    chosenFormats,
    editionHeart,
    saveEditionWish,
    wishPopover,
} from './support/edition-heart.ts';
import { heldRequests } from './support/held-requests.ts';
import { readBoxes } from './support/read-boxes.ts';

// Ten, whose demo wishes are for the Album (Vinyl/LP and Cassette), its
// Standard edition (CD) and two Releases of one other Edition.
const ten = '3d22d747-fada-49f5-b649-ca1901beb3f2';
const standard = 'Standard edition';

const press = (within: Locator, name: string) =>
    within.getByRole('button', { name, exact: true }).click();

const editionCard = (page: Page, name: string) =>
    page
        .getByRole('region', { name: 'Editions', exact: true })
        .getByRole('article')
        .filter({ has: page.getByRole('heading', { name, exact: true }) });

const count = (page: Page, edition: string) =>
    editionCard(page, edition).locator('[data-slot="wish-count"]');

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

const editionsHeading = (page: Page) =>
    page
        .getByRole('region', { name: 'Editions', exact: true })
        .getByRole('heading', { name: 'Editions', exact: true });

type Selections = {
    albumWishFormats: string[] | null;
    wishlistReleaseIds: string[];
    editions: {
        id: string;
        kind: string;
        name: string;
        wishlistFormats: string[] | null;
        wishlistCount: number;
        copies: { id: string }[];
    }[];
};

async function readSelections(base: string, albumId: string) {
    const response = await fetch(`${base}/api/albums/${albumId}/selections`);
    assert.equal(response.status, 200);
    return (await response.json()) as Selections;
}

/** What the app stores about the wishes for the Album. */
async function savedWishes(base: string, albumId: string) {
    const data = await readSelections(base, albumId);
    return {
        album: data.albumWishFormats,
        editions: data.editions.flatMap(({ name, wishlistFormats }) =>
            wishlistFormats ? [[name, wishlistFormats]] : [],
        ),
        releases: data.wishlistReleaseIds.length,
    };
}

/** Removes the Copies of the Album, as another tab would. */
async function removeCopies(base: string, albumId: string) {
    const { editions } = await readSelections(base, albumId);
    const response = await fetch(`${base}/api/albums/${albumId}/selections`, {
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
}

test(
    "an Edition's heart adds, changes and removes its own wish and counts its Releases",
    { timeout: 180_000 },
    () =>
        withDemoApp('edition-wish-browser', async (base, page) => {
            const before = await savedWishes(base, ten);
            const deluxe = (await readSelections(base, ten)).editions.find(
                ({ wishlistFormats, wishlistCount }) =>
                    wishlistFormats === null && wishlistCount === 2,
            )?.name;
            assert.ok(deluxe);
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${ten}`);

            // On for the wish for the whole Edition, and off with a count for
            // wishes for its Releases.
            const on = editionHeart(page, standard, true);
            const off = editionHeart(page, deluxe, false);
            await on.waitFor();
            assert.equal(await count(page, standard).count(), 0);
            assert.equal(await on.getAttribute('aria-pressed'), null);
            assert.equal(await count(page, deluxe).innerText(), '2');
            const releases = '2 Releases on your Wishlist';
            assert.equal(await description(off), releases);
            await off.hover();
            await page
                .locator('[data-slot="tooltip"]')
                .getByText(releases, { exact: true })
                .waitFor();

            // The menus no longer have a second way to the wishes.
            for (const name of ['Album actions', `${deluxe} actions`]) {
                await page.getByRole('button', { name, exact: true }).click();
                const items = page.getByRole('menuitem');
                await items.first().waitFor();
                assert.deepEqual(
                    (await items.allTextContents()).filter((text) =>
                        text.includes('Wishlist'),
                    ),
                    [],
                );
                await page.keyboard.press('Escape');
                await items.first().waitFor({ state: 'detached' });
            }

            // Add it by keyboard. A failure stays in the popover.
            const requests = heldRequests();
            let fail = true;
            await page.route('**/api/albums/*/wish', async (route) => {
                await requests.hold();
                if (!fail) return route.continue();
                return route.fulfill({
                    status: 500,
                    json: { error: 'The wish is stuck.' },
                });
            });
            await off.focus();
            await page.keyboard.press('Enter');
            const adding = wishPopover(page, false);
            await adding.getByText(deluxe, { exact: true }).waitFor();
            await adding.getByText(releases, { exact: true }).waitFor();
            assert.deepEqual(await chosenFormats(adding), ['Any format']);
            await press(adding, 'Vinyl/LP');
            await press(adding, 'Add');
            await requests.held();
            requests.releaseNext();
            await adding
                .getByRole('alert')
                .getByText('The wish is stuck.')
                .waitFor();
            fail = false;
            await press(adding, 'Add');
            await requests.held();
            requests.releaseNext();
            await adding.waitFor({ state: 'detached' });
            await page.unroute('**/api/albums/*/wish');
            const wished = editionHeart(page, deluxe, true);
            await waitForFocus(page, wished);
            assert.equal(await count(page, deluxe).innerText(), '2');
            assert.equal(await description(wished), releases);
            await page
                .getByRole('status')
                .getByText(`${deluxe} saved on Wishlist.`)
                .waitFor();
            assert.equal(
                await page
                    .getByRole('region', { name: 'Album details' })
                    .locator('[data-slot="wish-count"]')
                    .innerText(),
                '4',
            );
            assert.deepEqual(await savedWishes(base, ten), {
                ...before,
                editions: [...before.editions, [deluxe, ['vinyl']]],
            });

            // Change it on a phone, where the popover stays in the window.
            await page.setViewportSize({ width: 390, height: 844 });
            await wished.click();
            const existing = wishPopover(page, true);
            assert.deepEqual(await chosenFormats(existing), ['Vinyl/LP']);
            const [box] = await readBoxes(existing);
            assert.ok(box && box.x >= 8 && box.x + box.width <= 382);
            await press(existing, 'Any format');
            await press(existing, 'Save');
            await existing.waitFor({ state: 'detached' });
            assert.deepEqual((await savedWishes(base, ten)).editions.at(-1), [
                deluxe,
                [],
            ]);

            // Remove it, without a question.
            await wished.click();
            await press(existing, 'Remove');
            await existing.waitFor({ state: 'detached' });
            assert.equal(await page.getByRole('alertdialog').count(), 0);
            await waitForFocus(page, off);
            assert.deepEqual(await savedWishes(base, ten), before);
        }),
);

test(
    'the focus stays at the card whose first wish stores the Unknown edition',
    { timeout: 180_000 },
    () =>
        withDemoApp('edition-wish-browser', async (base, page) => {
            const album = {
                id: '00000000-0000-4000-8000-000000000002',
                title: 'A Test Album',
                artist: 'Test Artist',
                year: '2001',
                credits: [],
            };
            await page.route(`**/api/albums/${album.id}`, (route) =>
                route.fulfill({ json: album }),
            );
            // The Releases never arrive.
            const releases = heldRequests();
            await page.route(
                `**/api/albums/${album.id}/releases?*`,
                async (route) => {
                    await releases.hold();
                    await route.abort();
                },
            );
            const unknown = 'Unknown edition';
            await page.goto(`${base}/albums/${album.id}`);
            await editionHeart(page, unknown, false).waitFor();
            assert.deepEqual(
                (await readSelections(base, album.id)).editions,
                [],
            );
            await saveEditionWish(page, unknown, ['Digital']);
            await waitForFocus(page, editionHeart(page, unknown, true));
            assert.deepEqual((await savedWishes(base, album.id)).editions, [
                [unknown, ['digital']],
            ]);
            await page.keyboard.press('Enter');
            await press(wishPopover(page, true), 'Remove');
            await waitForFocus(page, editionHeart(page, unknown, false));
            assert.deepEqual((await savedWishes(base, album.id)).editions, []);
        }),
);

test(
    'removing the wish that alone kept an Edition moves the focus to the heading',
    { timeout: 180_000 },
    () =>
        withDemoApp('edition-wish-browser', async (base, page) => {
            const { albumId } = unlistedRelease;
            await page.goto(`${base}/albums/${albumId}`);
            await saveEditionWish(page, standard, []);
            await removeCopies(base, albumId);
            await page.reload();
            await editionHeart(page, standard, true).click();
            await press(wishPopover(page, true), 'Remove');
            await editionCard(page, standard).waitFor({ state: 'detached' });
            await waitForFocus(page, editionsHeading(page));
        }),
);

test(
    'a wish for an Edition that is gone is refused, and the page shows the current Editions',
    { timeout: 180_000 },
    () =>
        withDemoApp('edition-wish-browser', async (base, page) => {
            // Only its Copy keeps this Edition.
            const { albumId } = unlistedRelease;
            await page.goto(`${base}/albums/${albumId}`);
            await editionHeart(page, standard, false).click();
            const adding = wishPopover(page, false);
            await press(adding, 'CD');
            await removeCopies(base, albumId);

            // While the current Editions cannot be loaded, the popover stays.
            await page.route(
                '**/selections',
                (route) =>
                    route.fulfill({
                        status: 500,
                        json: { error: 'Not now.' },
                    }),
                { times: 1 },
            );
            await press(adding, 'Add');
            await adding
                .getByRole('alert')
                .filter({ hasText: /changed.*could not be loaded/iu })
                .waitFor();
            assert.deepEqual(await chosenFormats(adding), ['CD']);

            await press(adding, 'Add');
            await editionCard(page, standard).waitFor({ state: 'detached' });
            await adding.waitFor({ state: 'detached' });
            const outdated = page
                .getByRole('region', { name: 'Editions', exact: true })
                .getByRole('alert')
                .filter({ hasText: /Editions .* changed.*choose again/iu });
            await outdated.waitFor();
            await editionCard(page, 'Unknown edition').waitFor();
            await waitForFocus(page, editionsHeading(page));
            assert.deepEqual(await savedWishes(base, albumId), {
                album: null,
                editions: [],
                releases: 0,
            });

            // The next change takes the message away.
            await saveEditionWish(page, 'Unknown edition', []);
            assert.equal(await outdated.count(), 0);
        }),
);
