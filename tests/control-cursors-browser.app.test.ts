import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { wrongCursors } from './support/control-cursors.ts';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';
import { releaseFilters } from './support/release-filters.ts';

// A demo Library Album with three Editions.
const album = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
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

async function assertCursors(page: Page, where: string) {
    assert.deepEqual(await wrongCursors(page), [], where);
}

test(
    'every enabled control has the pointer cursor, and no disabled one or text field',
    { timeout: 180_000 },
    () =>
        withDemoApp('control-cursors', async (base, page) => {
            await page.route('**/artwork*', (route) =>
                route.fulfill({ status: 404 }),
            );
            for (const path of ['/', '/wishlist']) {
                await page.goto(`${base}${path}`);
                await page.locator('.collection-card').first().waitFor();
                await assertCursors(page, path);
                await page.goto(`${base}${path}?q=zzzz`);
                await page
                    .getByRole('button', { name: 'Clear filters' })
                    .waitFor();
                await assertCursors(page, `${path}, no match`);
            }

            // A new control without the cursor is found.
            await page.evaluate(() => {
                document.querySelector('main')!.insertAdjacentHTML(
                    'beforeend',
                    `<div id='new'>
                        <span role='slider'>role</span>
                        <span tabindex='0'>focus</span>
                        <button style='cursor: default'>button</button>
                        <input type='checkbox' id='apart' />
                        <label for='apart'>label</label>
                    </div>`,
                );
            });
            assert.equal((await wrongCursors(page)).length, 4);

            await page.goto(`${base}/search`);
            const submit = page
                .getByRole('main')
                .getByRole('button', { name: 'Search', exact: true });
            await submit.waitFor();
            assert.ok(await submit.isDisabled());
            await assertCursors(page, 'empty Search');
            await page.route('**/api/artists/search?*', (route) =>
                route.fulfill({ json: { artists: [artist], nextOffset: 25 } }),
            );
            await page.route('**/api/albums/search?*', (route) =>
                route.fulfill({
                    json: { albums: [catalogAlbum], nextOffset: 25 },
                }),
            );
            await page.goto(`${base}/search?q=catalog`);
            for (const list of ['Artist results', 'Album results'])
                await page
                    .getByRole('list', { name: list })
                    .getByRole('link')
                    .first()
                    .waitFor();
            await assertCursors(page, 'Search results');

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
                .getByRole('link')
                .first()
                .waitFor();
            await assertCursors(page, 'Artist page');
            await page.getByRole('button', { name: 'Artist actions' }).click();
            await page.getByRole('menuitem').first().waitFor();
            await assertCursors(page, 'Artist menu');

            await page.goto(`${base}/albums/${album}`);
            await page.locator('.release-row').first().waitFor();
            const wish = page
                .getByRole('region', { name: 'Album details' })
                .getByRole('button', { name: /Wishlist/u });
            await wish.waitFor();
            await assertCursors(page, 'Album page');
            const filters = releaseFilters(page);
            await filters.filter('Country').click();
            const countries = filters.list('Country');
            await countries.getByRole('button').first().click();
            await countries.getByRole('button', { name: 'Clear' }).waitFor();
            await assertCursors(page, 'list of a Release filter');
            await countries.getByRole('button', { name: 'Clear' }).click();
            await countries.getByRole('button', { name: 'Done' }).click();
            await countries.waitFor({ state: 'detached' });
            await wish.click();
            await page.getByRole('button', { name: 'Any format' }).waitFor();
            await assertCursors(page, 'wish popover');
            // While it saves, its button waits and its Formats are disabled.
            const saving = heldRequests();
            await page.route('**/api/**', async (route) => {
                if (route.request().method() !== 'GET') await saving.hold();
                await route.fallback();
            });
            const save = page.getByRole('button', { name: /^(Add|Save)$/u });
            await save.click();
            await saving.held();
            await page.locator('[data-pending]').first().waitFor();
            await assertCursors(page, 'wish popover while saving');
            saving.releaseAll();
            await save.waitFor({ state: 'detached' });

            const releaseMenu = page
                .getByRole('button', { name: /^Release actions for/u })
                .first();
            await releaseMenu.click();
            const move = page.getByRole('menuitem', {
                name: /another Edition/u,
            });
            await move.waitFor();
            await assertCursors(page, 'Release menu');
            await move.click();
            const dialog = page.getByRole('dialog');
            // The name field of a new Edition is in the same list of choices.
            await dialog.getByRole('radio', { name: /^New Edition/u }).click();
            await dialog.getByRole('textbox').waitFor();
            await assertCursors(page, 'Move dialog');
            await dialog.getByRole('button', { name: 'Cancel' }).click();
            await dialog.waitFor({ state: 'detached' });

            await page.getByRole('button', { name: 'Album actions' }).click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            await dialog.getByRole('switch').first().check();
            await dialog.locator('summary').first().click();
            await dialog.locator('.release-pick').first().waitFor();
            await assertCursors(page, 'Library dialog');
            await dialog.getByRole('button', { name: 'Close' }).click();
            await page.getByRole('alertdialog').waitFor();
            await assertCursors(page, 'confirmation dialog');
        }),
);
