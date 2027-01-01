import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';

// No Jacket Required, of which the demo owns one CD of the Expanded edition.
const albumId = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const title = 'No Jacket Required';
const expanded = 'Expanded edition (+1 track)';
// The 1985 US CD of the Expanded edition, and its 2011 digital Release.
const cdDate = '1985-04-17';
const digitalDate = '2011-01-11';
// Vinyl of the Standard edition.
const vinylDate = '1985';
const otherVinylDate = '1985-01-25';
const lastVinylDate = '2020-10-09';

const action = 'Remove from Wishlist';

type Wishes = {
    album: string[] | null;
    editions: Record<string, string[]>;
};

/** What the app stores about the wishes for the Album and its Editions. */
async function savedWishes(base: string): Promise<Wishes> {
    const { albumWishFormats, editions } = await readSelections(base);
    return {
        album: albumWishFormats,
        editions: Object.fromEntries(
            editions.flatMap(({ name, wishlistFormats }) =>
                wishlistFormats ? [[name, wishlistFormats]] : [],
            ),
        ),
    };
}

async function readSelections(base: string): Promise<{
    albumWishFormats: string[] | null;
    editions: {
        id: string;
        kind: string;
        name: string;
        wishlistFormats: string[] | null;
    }[];
}> {
    const response = await fetch(`${base}/api/albums/${albumId}/selections`);
    assert.equal(response.status, 200);
    return response.json();
}

/** Wishes for the Album, or for its Edition of that name, as another tab would. */
async function wish(base: string, formats: string[], edition?: string) {
    const { editions } = await readSelections(base);
    const found = editions.find(({ name }) => name === edition);
    const response = await fetch(`${base}/api/albums/${albumId}/wish`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            target: found
                ? { type: 'edition', editionId: found.id, kind: found.kind }
                : { type: 'album' },
            formats,
        }),
    });
    assert.equal(response.status, 200, await response.text());
}

/** The Library button of the Release's row, which adds it or is on. */
const libraryButton = (page: Page, date: string, on = false) =>
    page
        .getByRole('region', { name: 'Releases', exact: true })
        .getByRole('listitem')
        .filter({ has: page.locator(`time[datetime="${date}"]`) })
        .getByRole('button', {
            name: on ? 'In Library: edit collection…' : 'Add to Library',
            exact: true,
        });

const toast = (page: Page, text: string) =>
    page.locator('[data-toast-kind="success"]').filter({ hasText: text });
const offer = (page: Page) =>
    page
        .locator('[data-toast-kind="success"]')
        .filter({ has: page.getByRole('button', { name: action }) });
const offerButton = (page: Page) =>
    page.getByRole('button', { name: action, exact: true });

const hasFocus = (locator: Locator) =>
    readUntil(
        () => locator.evaluate((element) => element === document.activeElement),
        Boolean,
    );

test(
    'the toast of an added Release names the fulfilled wishes and removes them, by keyboard',
    { timeout: 180_000 },
    () =>
        withDemoApp('fulfilled-wish-browser', async (base, page) => {
            await wish(base, []);
            await wish(base, ['cd', 'digital'], expanded);
            await wish(base, [], 'Deluxe edition');
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${albumId}`);
            await libraryButton(page, cdDate).focus();
            await page.keyboard.press('Enter');
            const shown = offer(page);
            await shown.waitFor();
            assert.match(
                await shown.innerText(),
                new RegExp(`Done: ${title} added to Library\\.`, 'u'),
            );
            await shown
                .getByText('These wishes are now fulfilled:', { exact: true })
                .waitFor();
            assert.deepEqual(
                await shown.getByRole('listitem').allInnerTexts(),
                ['Any edition (any format)', `${expanded} (CD, Digital)`],
            );

            // F6 goes to the button and back.
            const added = libraryButton(page, cdDate, true);
            assert.equal(await hasFocus(added), true);
            await page.keyboard.press('F6');
            assert.equal(await hasFocus(offerButton(page)), true);
            await page.keyboard.press('F6');
            assert.equal(await hasFocus(added), true);

            // A failure stays in the toast, and the wishes stay too.
            const requests = heldRequests();
            let fail = true;
            await page.route('**/api/albums/*/wish', async (route) => {
                await requests.hold();
                if (!fail) return route.continue();
                return route.fulfill({
                    status: 500,
                    json: { error: 'The wishes are stuck.' },
                });
            });
            await page.keyboard.press('F6');
            await page.keyboard.press('Enter');
            await requests.held();
            await offerButton(page).locator('[data-slot="spinner"]').waitFor();
            requests.releaseNext();
            await shown
                .getByRole('alert')
                .getByText('The wishes are stuck.')
                .waitFor();
            assert.equal(await hasFocus(offerButton(page)), true);
            const albumHeart = (on: boolean) =>
                page.getByRole('button', {
                    name: on
                        ? 'On Wishlist: change or remove Album wish'
                        : 'Add Album to Wishlist',
                    exact: true,
                });
            await albumHeart(true).waitFor();

            // Trying again removes them, and the hearts and counts follow.
            fail = false;
            await page.keyboard.press('Enter');
            await requests.held();
            requests.releaseNext();
            await shown.waitFor({ state: 'detached' });
            await toast(
                page,
                `Any edition of ${title} and ${expanded} removed from Wishlist.`,
            ).waitFor();
            assert.equal(await hasFocus(added), true);
            await albumHeart(false).waitFor();
            await page
                .getByRole('button', {
                    name: `Add ${expanded} to Wishlist`,
                    exact: true,
                })
                .waitFor();
            assert.equal(
                await page
                    .getByRole('region', { name: 'Album details' })
                    .locator('[data-slot="wish-count"]')
                    .innerText(),
                '1',
            );
            assert.deepEqual(await savedWishes(base), {
                album: null,
                editions: { 'Deluxe edition': [] },
            });
        }),
);

test(
    'the offer stays for 12 seconds, or while it is pointed at or has the focus, and changes nothing by itself',
    { timeout: 180_000 },
    () =>
        withDemoApp('fulfilled-wish-browser', async (base, page) => {
            await wish(base, ['cd', 'digital']);
            const before = await savedWishes(base);
            await page.clock.install();
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${albumId}`);
            await libraryButton(page, cdDate).waitFor();
            // Only the test moves the page's clock from here on.
            await page.clock.pauseAt(Date.now() + 60_000);

            // A Copy that fulfils no wish brings a plain toast.
            await libraryButton(page, vinylDate).click();
            const plain = toast(page, `${title} added to Library.`);
            await plain.waitFor();
            assert.equal(await offerButton(page).count(), 0);

            // The offer does not join it, though the message is the same.
            await libraryButton(page, cdDate).click();
            const shown = offer(page);
            await shown.waitFor();
            await shown
                .getByText('This wish is now fulfilled:', { exact: true })
                .waitFor();
            await page.clock.runFor(6_100);
            assert.equal(await plain.count(), 1);

            await shown.hover();
            await page.clock.runFor(60_000);
            assert.equal(await shown.count(), 1);
            // Still pointed at when the focus comes and goes.
            await page.keyboard.press('F6');
            assert.equal(await hasFocus(offerButton(page)), true);
            await page.keyboard.press('F6');
            await page.clock.runFor(60_000);
            assert.equal(await shown.count(), 1);
            await page.keyboard.press('F6');
            await page.mouse.move(600, 800);
            await page.clock.runFor(60_000);
            assert.equal(await shown.count(), 1);

            // The rest of its time runs once neither holds it.
            await page.keyboard.press('F6');
            await page.clock.runFor(5_500);
            assert.equal(await shown.count(), 1);
            await page.clock.runFor(500);
            await shown.waitFor({ state: 'detached' });
            assert.deepEqual(await savedWishes(base), before);

            // After a press the focus goes back to the page, not to the toast
            // that is still there.
            await libraryButton(page, digitalDate).click();
            await shown.waitFor();
            await libraryButton(page, otherVinylDate).click();
            await plain.nth(1).waitFor();
            await offerButton(page).click();
            await shown.waitFor({ state: 'detached' });
            await plain.waitFor();
            assert.equal(
                await hasFocus(libraryButton(page, otherVinylDate, true)),
                true,
            );
            assert.deepEqual(await savedWishes(base), {
                album: null,
                editions: {},
            });

            // It goes with the page, which alone shows what its button does.
            await wish(base, ['vinyl']);
            await libraryButton(page, lastVinylDate).click();
            await shown.waitFor();
            await page
                .getByRole('link', { name: /^Wishlist/u })
                .first()
                .click();
            await page.getByRole('heading', { name: 'Wishlist' }).waitFor();
            // The page's clock stands still, so time does not take it away.
            await offerButton(page).waitFor({ state: 'detached' });
            assert.deepEqual(await savedWishes(base), {
                album: ['vinyl'],
                editions: {},
            });
        }),
);

test(
    'the toast of a Library dialog save removes what its Copies fulfil, on a phone',
    { timeout: 180_000 },
    () =>
        withDemoApp('fulfilled-wish-browser', async (base, page) => {
            await wish(base, ['vinyl']);
            await wish(base, [], 'Standard edition');
            await wish(base, ['digital'], 'Deluxe edition');
            await page.setViewportSize({ width: 390, height: 844 });
            await page.goto(`${base}/albums/${albumId}`);
            await page
                .getByRole('button', { name: 'Album actions', exact: true })
                .click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            for (const [edition, format] of [
                ['Standard edition', 'Vinyl/LP'],
                ['Deluxe edition', 'Digital'],
            ] as const) {
                await dialog.getByLabel(edition, { exact: true }).check();
                await dialog
                    .getByRole('group', { name: edition, exact: true })
                    .getByLabel(format, { exact: true })
                    .first()
                    .check();
            }
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'detached' });
            const shown = offer(page);
            await shown.getByText('Library selections saved.').waitFor();
            assert.deepEqual(
                await shown.getByRole('listitem').allInnerTexts(),
                [
                    'Any edition (Vinyl/LP)',
                    'Standard edition (any format)',
                    'Deluxe edition (Digital)',
                ],
            );

            // Another tab changes one wish before the press.
            await wish(base, ['cassette']);
            await offerButton(page).click();
            await shown.waitFor({ state: 'detached' });
            await toast(
                page,
                'Standard edition and Deluxe edition removed from Wishlist.',
            ).waitFor();
            await toast(
                page,
                `Any edition of ${title} kept on Wishlist, as no new Copy fulfils it now.`,
            ).waitFor();
            assert.deepEqual(await savedWishes(base), {
                album: ['cassette'],
                editions: {},
            });
            assert.equal(
                await hasFocus(
                    page.getByRole('button', {
                        name: 'Album actions',
                        exact: true,
                    }),
                ),
                true,
            );
        }),
);

test(
    'an open Library dialog can be used through the offer, whose buttons still work',
    { timeout: 180_000 },
    () =>
        withDemoApp('fulfilled-wish-browser', async (base, page) => {
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            // An open dialog hides the toasts from assistive technology.
            const press = page.locator('[data-toast-action]');
            const shown = page
                .locator('[data-toast-kind]')
                .filter({ has: press });
            const openDialog = async (date: string) => {
                await libraryButton(page, date).click();
                await shown.waitFor();
                await libraryButton(page, date, true).click();
                await dialog
                    .locator('.release-pick input:checked')
                    .first()
                    .waitFor();
            };
            await wish(base, []);
            await page.clock.install();
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${albumId}`);
            await openDialog(cdDate);

            // What a press meets on a grid over the toast, if it is the toast.
            const met = await shown.evaluate((toast) => {
                const { left, top, right, bottom } =
                    toast.getBoundingClientRect();
                const parts = new Set<string>();
                for (let x = left + 2; x < right; x += 6)
                    for (let y = top + 2; y < bottom; y += 6) {
                        const element = document.elementFromPoint(x, y);
                        if (toast.contains(element))
                            parts.add(
                                element?.closest('button')?.textContent ??
                                    'the toast',
                            );
                    }
                return [...parts].toSorted();
            });
            assert.deepEqual(met, ['Dismiss', action]);

            // The offer works there, and the choices can still be saved.
            await dialog
                .getByRole('switch', { name: expanded, exact: true })
                .check();
            await dialog
                .getByRole('checkbox', { name: 'Cassette', exact: true })
                .check();
            await press.click();
            await toast(
                page,
                `Any edition of ${title} removed from Wishlist.`,
            ).waitFor();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog.waitFor({ state: 'detached' });
            assert.deepEqual(await savedWishes(base), {
                album: null,
                editions: {},
            });
            await page
                .getByRole('button', {
                    name: 'In Library: remove Album',
                    exact: true,
                })
                .waitFor();

            // Pointing at what shows through does not keep the toast.
            await wish(base, []);
            await openDialog(digitalDate);
            const box = await shown.boundingBox();
            assert.ok(box);
            await page.mouse.move(box.x + 30, box.y + 12);
            await page.clock.fastForward(12_000);
            await shown.waitFor({ state: 'detached', timeout: 5_000 });
        }),
);

test(
    'the focus does not go to a wish popover that is closing, and the pending offer keeps its size',
    { timeout: 180_000 },
    () =>
        withDemoApp('fulfilled-wish-browser', async (base, page) => {
            await wish(base, []);
            const requests = heldRequests();
            await page.route('**/api/albums/*/wish', async (route) => {
                await requests.hold();
                return route.continue();
            });
            await page.setViewportSize({ width: 390, height: 844 });
            await page.goto(`${base}/albums/${albumId}`);
            // The popover is still fading out when the wish is removed.
            await page.addStyleTag({
                content:
                    '[data-slot="wish-popover"][data-ending-style] { transition-duration: 60s !important; }',
            });
            await libraryButton(page, cdDate).click();
            const shown = offer(page);
            await shown.waitFor();
            await page
                .getByRole('button', {
                    name: 'On Wishlist: change or remove Album wish',
                    exact: true,
                })
                .click();
            await page
                .getByRole('button', { name: 'Any format', exact: false })
                .waitFor();
            const sizes = async () =>
                (await readBoxes(shown, offerButton(page))).map((box) => [
                    box?.width,
                    box?.height,
                ]);
            const before = await sizes();
            await offerButton(page).click();
            await requests.held();
            const spinner = offerButton(page).locator('[data-slot="spinner"]');
            await spinner.waitFor();
            assert.deepEqual(await sizes(), before);
            const [button, content] = await readBoxes(
                offerButton(page),
                offerButton(page).locator('.button-pending-content'),
            );
            assert.ok(button && content);
            const room = [
                content.x - button.x,
                button.x + button.width - content.x - content.width,
            ];
            assert.ok(
                room.every((space) => space >= 8),
                `${room.join(' and ')} px beside the Spinner and the label`,
            );
            requests.releaseNext();
            await shown.waitFor({ state: 'detached' });
            assert.equal(
                await hasFocus(libraryButton(page, cdDate, true)),
                true,
            );
        }),
);
