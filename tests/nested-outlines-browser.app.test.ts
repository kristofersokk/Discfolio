import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { readUntil } from './support/read-until.ts';

// A demo Library Album with three Editions and Releases of unknown Format.
const album = 'e6c09cdc-f128-4c56-a00e-a1a1872947fb';

const artist = {
    id: '20000000-0000-4000-8000-000000000001',
    name: 'Catalog Artist',
    disambiguation: null,
    type: 'Person',
    country: 'GB',
};
const catalogAlbum = {
    id: '20000000-0000-4000-8000-000000000002',
    title: 'Catalog Album',
    artist: artist.name,
    year: '2020',
    credits: [{ id: artist.id, name: artist.name, joinPhrase: '' }],
};

/**
 * The outlined elements inside another outlined element, by their text or
 * class. Fields, checkboxes, radios, chips (list items) and the badges on
 * result cards are exempt.
 */
function nestedOutlines(page: Page) {
    return page.evaluate(() => {
        const clear = (color: string) =>
            color === 'transparent' ||
            /^rgba\(.*,\s*0\)$|\/\s*0\)$/u.test(color);
        const outlined = (element: Element) => {
            const style = getComputedStyle(element);
            return (
                element.getClientRects().length > 0 &&
                (['top', 'right', 'bottom', 'left'] as const).every(
                    (side) =>
                        parseFloat(
                            style.getPropertyValue(`border-${side}-width`),
                        ) > 0 &&
                        !clear(style.getPropertyValue(`border-${side}-color`)),
                )
            );
        };
        return [...document.body.querySelectorAll('*')]
            .filter(
                (element) =>
                    !element.matches(
                        'input, select, textarea, li, .browse-badge',
                    ) &&
                    element.getAttribute('role') !== 'radio' &&
                    outlined(element),
            )
            .filter((element) => {
                let parent = element.parentElement;
                while (parent && !outlined(parent))
                    parent = parent.parentElement;
                return parent !== null;
            })
            .map(
                (element) =>
                    element.getAttribute('aria-label') ||
                    element.textContent ||
                    element.className,
            );
    });
}

async function assertNoNestedOutlines(page: Page, where: string) {
    assert.deepEqual(
        // A button's colours may still be in transition.
        await readUntil(
            () => nestedOutlines(page),
            (found) => found.length === 0,
        ),
        [],
        where,
    );
}

test(
    'no outlined element sits inside an outlined card, panel, dialog, empty state or toast',
    { timeout: 180_000 },
    () =>
        withDemoApp('nested-outlines', async (base, page) => {
            await page.route('**/artwork*', (route) =>
                route.fulfill({ status: 404 }),
            );
            for (const path of ['/', '/wishlist']) {
                await page.goto(`${base}${path}`);
                await page
                    .locator('.collection-card')
                    .getByRole('img', { name: 'Album cover missing' })
                    .first()
                    .waitFor();
                await assertNoNestedOutlines(page, path);
                await page.goto(`${base}${path}?q=zzzz`);
                await page
                    .getByRole('button', { name: 'Clear filters' })
                    .waitFor();
                await assertNoNestedOutlines(page, `${path}, no match`);
            }

            await page.route('**/api/artists/search?*', (route) =>
                route.fulfill({ json: { artists: [artist], nextOffset: 25 } }),
            );
            await page.route('**/api/albums/search?*', (route) =>
                route.fulfill({
                    json: { albums: [catalogAlbum], nextOffset: 25 },
                }),
            );
            await page.goto(`${base}/search?q=catalog`);
            await page
                .getByRole('list', { name: 'Artist results' })
                .getByRole('link', { name: artist.name })
                .waitFor();
            await page
                .getByRole('list', { name: 'Album results' })
                .getByRole('img', { name: 'Album cover missing' })
                .waitFor();
            await assertNoNestedOutlines(page, 'Search results');

            await page.route(`**/api/artists/${artist.id}`, (route) =>
                route.fulfill({ json: artist }),
            );
            await page.route(`**/api/artists/${artist.id}/albums?*`, (route) =>
                route.fulfill({
                    json: {
                        albums: [catalogAlbum],
                        ineligibleIds: [],
                        nextOffset: null,
                        total: 1,
                    },
                }),
            );
            await page.goto(`${base}/artists/${artist.id}`);
            await page
                .getByRole('list', { name: 'Discography' })
                .getByRole('img', { name: 'Album cover missing' })
                .waitFor();
            await assertNoNestedOutlines(page, 'Artist discography');

            // Each error in the page's two cards has a Retry button.
            const failing =
                /\/api\/(library|artists\/[^/]+\/(image|eligibility|albums.*))$/u;
            await page.route(failing, (route) =>
                route.fulfill({ status: 500, json: { error: 'Offline.' } }),
            );
            await page.reload();
            for (const name of [
                'Retry Artist image',
                'Retry',
                'Retry eligibility',
                'Retry saved albums',
            ])
                await page.getByRole('button', { name, exact: true }).waitFor();
            await assertNoNestedOutlines(page, 'Artist page with errors');
            await page.unroute(failing);

            // Failed exact covers show their own Retry button in the dialog.
            await page.route('**/api/releases/*/artwork*', (route) =>
                route.fulfill({ status: 500 }),
            );
            await page.goto(`${base}/albums/${album}`);
            // Each of these comes with a response of its own.
            const panel = page.getByRole('region', { name: 'Album details' });
            const card = page
                .getByRole('region', { name: 'Editions', exact: true })
                .getByRole('article')
                .first();
            for (const list of ['Library', 'Wishlist']) {
                await panel
                    .getByRole('button', {
                        name: new RegExp(`^(In|On|Add Album to) ${list}`, 'u'),
                    })
                    .waitFor();
                await card
                    .getByRole('button', {
                        name: new RegExp(`^(Add|Remove) .+ ${list}$`, 'u'),
                    })
                    .waitFor();
            }
            await card
                .getByRole('img', { name: 'Album cover missing' })
                .waitFor();
            await page
                .locator('.release-row')
                .getByRole('button', { name: 'Retry artwork' })
                .first()
                .waitFor();
            await assertNoNestedOutlines(page, 'Album page');

            // A missing cover is told apart from its card by its fill.
            const [cover, pageColour] = await card
                .getByRole('img', { name: 'Album cover missing' })
                .evaluate((missing) => {
                    const probe = document.createElement('div');
                    probe.style.color = 'var(--color-background)';
                    missing.append(probe);
                    const expected = getComputedStyle(probe).color;
                    probe.remove();
                    return [
                        getComputedStyle(missing).backgroundColor,
                        expected,
                    ];
                });
            assert.equal(
                cover,
                pageColour,
                'a missing cover has the page colour',
            );

            const openFromMenu = async (
                menu: string | RegExp,
                item: string | RegExp,
            ) => {
                await page.getByRole('button', { name: menu }).first().click();
                await page.getByRole('menuitem', { name: item }).click();
                await page.getByRole('dialog').waitFor();
            };
            const close = async (name: string) => {
                await page
                    .getByRole('dialog')
                    .getByRole('button', { name, exact: true })
                    .click();
                await page.getByRole('dialog').waitFor({ state: 'detached' });
            };

            await openFromMenu('Album actions', 'View metadata');
            await assertNoNestedOutlines(page, 'metadata dialog');
            await close('Close');

            await openFromMenu(/^Release actions for/u, /another Edition/u);
            await assertNoNestedOutlines(page, 'Move dialog');
            await close('Cancel');

            await openFromMenu('Album actions', 'Manage Library');
            const dialog = page.getByRole('dialog');
            await dialog.locator('.edition-switch').first().click();
            await dialog.locator('summary').first().click();
            await dialog
                .getByRole('button', { name: 'Retry artwork' })
                .first()
                .waitFor();
            await assertNoNestedOutlines(page, 'collection dialog');

            await page.route('**/api/library/**', (route) =>
                route.request().method() === 'GET'
                    ? route.continue()
                    : route.fulfill({
                          status: 500,
                          json: { message: 'Could not save.' },
                      }),
            );
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await page
                .getByRole('button', { name: 'Dismiss notification' })
                .first()
                .waitFor();
            await assertNoNestedOutlines(page, 'toast');
        }),
);
