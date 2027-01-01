import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';

// A demo Library Album with no wishes.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
// Ten, whose demo wishes are for the Album (Vinyl/LP and Cassette), its
// Standard edition (CD) and two of its Releases.
const ten = '3d22d747-fada-49f5-b649-ca1901beb3f2';

const heart = (page: Page, on: boolean) =>
    page.getByRole('button', {
        name: on
            ? 'On Wishlist: change or remove Album wish'
            : 'Add Album to Wishlist',
        exact: true,
    });
const popover = (page: Page, exists: boolean) =>
    page.getByRole('dialog', {
        name: exists ? 'On your Wishlist' : 'Add to Wishlist',
        exact: true,
    });
const press = (within: Page | Locator, name: string) =>
    within.getByRole('button', { name, exact: true }).click();

/** The names of the Format chips that are chosen. */
const chosen = (dialog: Locator) =>
    dialog
        .getByRole('group', { name: 'Formats' })
        .getByRole('button', { pressed: true })
        .evaluateAll((chips) =>
            chips.map((chip) => chip.textContent?.replace(/^✓ /u, '')),
        );

/** The accessible description of the element, from `aria-describedby`. */
const description = (locator: Locator) =>
    locator.evaluate((element) =>
        (element.getAttribute('aria-describedby') ?? '')
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .trim(),
    );

async function assertFocused(locator: Locator, message: string) {
    assert.equal(
        await readUntil(
            () =>
                locator.evaluate(
                    (element) => element === document.activeElement,
                ),
            Boolean,
        ),
        true,
        message,
    );
}

/** What the app stores about the wishes for the Album. */
async function savedWishes(base: string, albumId: string) {
    const data = (await (
        await fetch(`${base}/api/albums/${albumId}/selections`)
    ).json()) as {
        albumWishFormats: string[] | null;
        wishlistReleaseIds: string[];
        editions: { name: string; wishlistFormats: string[] | null }[];
    };
    return {
        album: data.albumWishFormats,
        editions: data.editions.flatMap(({ name, wishlistFormats }) =>
            wishlistFormats ? [[name, wishlistFormats]] : [],
        ),
        releases: data.wishlistReleaseIds.length,
    };
}

test(
    "an Album's heart adds, changes and removes its wish in a popover",
    { timeout: 180_000 },
    () =>
        withDemoApp('album-wish-browser', async (base, page) => {
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const adding = popover(page, false);
            await heart(page, false).click();
            await adding
                .getByText('Any edition of No Jacket Required')
                .waitFor();
            assert.deepEqual(await chosen(adding), ['Any format']);
            // No wish is below this one, so nothing is counted.
            assert.equal(
                await page.locator('[data-slot="wish-count"]').count(),
                0,
            );
            assert.equal(await description(heart(page, false)), '');

            // The Formats combine, and "Any format" stands for none of them.
            await press(adding, 'Cassette');
            await press(adding, 'Vinyl/LP');
            assert.deepEqual(await chosen(adding), ['Vinyl/LP', 'Cassette']);
            await press(adding, 'Any format');
            assert.deepEqual(await chosen(adding), ['Any format']);
            await press(adding, 'CD');
            await press(adding, 'CD');
            assert.deepEqual(await chosen(adding), ['Any format']);

            // Closing drops the choices without a question.
            await press(adding, 'CD');
            await page.keyboard.press('Escape');
            await adding.waitFor({ state: 'detached' });
            await assertFocused(heart(page, false), 'focus after Escape');
            assert.equal(await page.getByRole('alertdialog').count(), 0);
            await heart(page, false).click();
            assert.deepEqual(await chosen(adding), ['Any format']);
            await page.mouse.click(5, 5);
            await adding.waitFor({ state: 'detached' });
            assert.equal(
                (await savedWishes(base, noJacketRequired)).album,
                null,
            );

            // While it saves, the popover stays and its button shows it. A
            // failure is told there, with the choices kept.
            const requests = heldRequests();
            let fail = true;
            await page.route('**/api/albums/*/wish', async (route) => {
                await requests.hold();
                if (!fail) return route.continue();
                return route.fulfill({
                    status: 500,
                    json: { error: 'The wish was not saved. Please retry.' },
                });
            });
            await heart(page, false).click();
            await press(adding, 'Vinyl/LP');
            await press(adding, 'Add');
            await requests.held();
            const add = adding.getByRole('button', { name: 'Add' });
            await add.locator('[data-slot="spinner"]').waitFor();
            assert.equal(await add.getAttribute('data-pending'), '');
            assert.equal(
                await adding
                    .getByRole('button', { name: 'CD', exact: true })
                    .isDisabled(),
                true,
            );
            await page.keyboard.press('Escape');
            assert.equal(await adding.getAttribute('aria-busy'), 'true');
            requests.releaseNext();
            await adding
                .getByRole('alert')
                .getByText('The wish was not saved. Please retry.')
                .waitFor();
            assert.deepEqual(await chosen(adding), ['Vinyl/LP']);
            await heart(page, false).waitFor();
            await assertFocused(add, 'focus after a failure');

            fail = false;
            await press(adding, 'Add');
            await requests.held();
            assert.equal(await adding.getByRole('alert').count(), 0);
            await page.mouse.click(5, 5);
            assert.equal(await adding.getAttribute('aria-busy'), 'true');
            requests.releaseNext();
            await adding.waitFor({ state: 'detached' });
            await assertFocused(heart(page, true), 'focus after adding');
            assert.equal(
                await heart(page, true).getAttribute('aria-pressed'),
                null,
            );
            assert.equal(await heart(page, true).innerText(), 'On Wishlist');
            await page
                .getByRole('status')
                .getByText(
                    'Any edition of No Jacket Required saved on Wishlist.',
                )
                .waitFor();
            await page
                .getByRole('link', {
                    name: 'Wishlist',
                    description: '51 albums',
                })
                .waitFor();
            assert.deepEqual(await savedWishes(base, noJacketRequired), {
                album: ['vinyl'],
                editions: [],
                releases: 0,
            });
            await page.unroute('**/api/albums/*/wish');

            // Everything by keyboard: change the Formats, then remove the wish
            // without a question.
            const existing = popover(page, true);
            await heart(page, true).focus();
            await page.keyboard.press('Enter');
            await assertFocused(
                existing.getByRole('button', { name: 'Any format' }),
                'focus after opening',
            );
            assert.deepEqual(await chosen(existing), ['Vinyl/LP']);
            await page.keyboard.press('Tab');
            await page.keyboard.press('Space');
            await page.keyboard.press('Tab');
            await page.keyboard.press('Space');
            assert.deepEqual(await chosen(existing), ['CD']);
            const save = existing.getByRole('button', { name: 'Save' });
            await save.focus();
            await page.keyboard.press('Enter');
            await existing.waitFor({ state: 'detached' });
            await assertFocused(heart(page, true), 'focus after saving');
            assert.deepEqual(
                (await savedWishes(base, noJacketRequired)).album,
                ['cd'],
            );
            await page.keyboard.press('Enter');
            await existing.getByRole('button', { name: 'Remove' }).focus();
            await page.keyboard.press('Enter');
            await existing.waitFor({ state: 'detached' });
            assert.equal(await page.getByRole('alertdialog').count(), 0);
            await assertFocused(heart(page, false), 'focus after removing');
            assert.equal(
                (await savedWishes(base, noJacketRequired)).album,
                null,
            );
        }),
);

test(
    "an Album's heart counts the wishes below it and leaves them alone",
    { timeout: 180_000 },
    () =>
        withDemoApp('album-wish-below-browser', async (base, page) => {
            const others = {
                editions: [['Standard edition', ['cd']]],
                releases: 2,
            };
            assert.deepEqual(await savedWishes(base, ten), {
                album: ['vinyl', 'cassette'],
                ...others,
            });
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${ten}`);
            const count = page
                .getByRole('region', { name: 'Album details' })
                .locator('[data-slot="wish-count"]');
            const tooltip = page.locator('[data-slot="tooltip"]');
            const also = '1 Edition and 2 Releases also on your Wishlist';
            assert.equal(await count.innerText(), '3');
            assert.equal(await description(heart(page, true)), also);
            await heart(page, true).hover();
            await tooltip.getByText(also, { exact: true }).waitFor();
            assert.equal(await heart(page, true).getAttribute('title'), null);

            // On a phone the popover stands in the window, above the
            // navigation bar: also when the heart is just above that, and
            // when the popover would end behind the bar.
            await page.setViewportSize({ width: 390, height: 600 });
            const existing = popover(page, true);
            let behindBar = 0;
            for (const block of ['start', 'end', 'bar'] as const) {
                await heart(page, true).evaluate(
                    (element, [position, bottom]) => {
                        if (position !== 'bar')
                            element.scrollIntoView({
                                block: position,
                                behavior: 'instant',
                            });
                        else
                            scrollBy({
                                top:
                                    element.getBoundingClientRect().bottom -
                                    bottom,
                                behavior: 'instant',
                            });
                    },
                    [block, behindBar] as const,
                );
                await heart(page, true).click();
                await existing.getByText(also, { exact: true }).waitFor();
                await tooltip.waitFor({ state: 'detached' });
                const boxes = () =>
                    readBoxes(
                        existing,
                        page.getByRole('navigation', {
                            name: 'Main navigation',
                        }),
                        heart(page, true),
                    );
                const [box, bar, button] = await readUntil(
                    boxes,
                    ([shown]) => (shown?.y ?? 0) > 0,
                );
                assert.ok(box && bar && button);
                assert.ok(box.x >= 8 && box.x + box.width <= 382, block);
                assert.ok(box.y >= 0 && box.y + box.height <= bar.y, block);
                assert.ok(
                    box.y >= button.y + button.height ||
                        box.y + box.height <= button.y,
                    `${block}: the popover covers no heart`,
                );
                if (block === 'end') assert.ok(box.y < button.y, 'upwards');
                behindBar = bar.y + bar.height / 2 - box.height - 8;
                await page.keyboard.press('Escape');
                await existing.waitFor({ state: 'detached' });
            }

            await heart(page, true).click();
            await press(existing, 'Remove');
            await existing.waitFor({ state: 'detached' });
            assert.deepEqual(await savedWishes(base, ten), {
                album: null,
                ...others,
            });
            assert.equal(await count.innerText(), '3');
            assert.equal(
                await description(heart(page, false)),
                '1 Edition and 2 Releases on your Wishlist',
            );
        }),
);

test(
    'an Album is wished for before its Editions are known, and shows everywhere',
    { timeout: 180_000 },
    () =>
        withDemoApp('album-wish-unknown-browser', async (base, page) => {
            const artist = {
                id: '00000000-0000-4000-8000-000000000001',
                name: 'Test Artist',
                disambiguation: null,
                type: 'Person',
                country: 'GB',
            };
            const album = {
                id: '00000000-0000-4000-8000-000000000002',
                title: 'A Test Album',
                artist: artist.name,
                year: '2001',
                credits: [{ id: artist.id, name: artist.name, joinPhrase: '' }],
            };
            for (const [url, json] of [
                [`**/api/albums/${album.id}`, album],
                [`**/api/artists/${artist.id}`, artist],
                [
                    `**/api/artists/${artist.id}/albums?*`,
                    {
                        albums: [album],
                        ineligibleIds: [],
                        eligibleIds: [album.id],
                        nextOffset: null,
                        total: 1,
                    },
                ],
                [
                    `**/api/artists/${artist.id}/eligibility`,
                    { ineligibleIds: [], eligibleIds: [album.id] },
                ],
            ] as const)
                await page.route(url, (route) => route.fulfill({ json }));
            // The Releases never arrive.
            const releases = heldRequests();
            await page.route(
                `**/api/albums/${album.id}/releases?*`,
                async (route) => {
                    await releases.hold();
                    await route.abort();
                },
            );
            await page.goto(`${base}/albums/${album.id}`);
            await heart(page, false).click();
            await press(popover(page, false), 'Digital');
            await press(popover(page, false), 'Add');
            await heart(page, true).waitFor();
            const { editions } = (await (
                await fetch(`${base}/api/albums/${album.id}/selections`)
            ).json()) as { editions: unknown[] };
            assert.deepEqual(editions, []);

            await page.goto(`${base}/artists/${artist.id}`);
            await page
                .getByRole('listitem')
                .filter({ hasText: album.title })
                .getByText('On Wishlist', { exact: true })
                .waitFor();

            // The Wishlist names it first, with its Formats on a line below.
            await page.goto(`${base}/wishlist?q=${encodeURIComponent('Te')}`);
            const card = (title: string) =>
                page
                    .getByRole('list', { name: 'Wishlist albums' })
                    .getByRole('listitem')
                    .filter({
                        has: page.locator('strong', {
                            hasText: new RegExp(`^${title}$`, 'u'),
                        }),
                    });
            await card(album.title).waitFor();
            const lines = (title: string) =>
                card(title)
                    .locator('[data-slot="card-editions"] > div')
                    .allInnerTexts();
            assert.deepEqual(await lines(album.title), [
                'Any edition\nDigital',
            ]);
            const [first, second] = await lines('Ten');
            assert.equal(first, 'Any edition\nVinyl/LP, Cassette');
            assert.equal(second, 'Standard edition · CD');
            await page
                .getByRole('link', {
                    name: /^A Test Album Test Artist Any edition Digital$/u,
                })
                .waitFor();
            const wishes = card('Ten').locator(
                '[data-slot="card-editions"] > div',
            );
            const [above, below] = await readBoxes(
                wishes.nth(0),
                wishes.nth(1),
            );
            assert.ok(above && below);
            assert.equal(Math.round(below.y - above.y - above.height), 12);
            // The Format filter finds it.
            await page.goto(`${base}/wishlist?format=cassette`);
            await card('Ten').waitFor();
            assert.deepEqual(
                (await lines('Ten')).filter((line) => line.startsWith('Any')),
                ['Any edition\nVinyl/LP, Cassette'],
            );
            assert.equal(await card(album.title).count(), 0);
        }),
);
