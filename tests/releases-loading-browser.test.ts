import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';

// A demo Library Album whose Releases fall into three Editions.
const albumId = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';

async function assertVisuallyHidden(text: Locator) {
    const box = await text.boundingBox();
    assert.ok(box === null || (box.width <= 1 && box.height <= 1));
}

/** Holds the matching API responses until `release` is called. */
async function hold(page: Page, pattern: string) {
    let release!: (mode?: 'ok' | 'error') => void;
    const gate = new Promise<'ok' | 'error'>((resolve) => {
        release = (mode = 'ok') => resolve(mode);
    });
    let requested!: () => void;
    const first = new Promise<void>((resolve) => {
        requested = resolve;
    });
    await page.route(pattern, async (route) => {
        requested();
        if ((await gate) === 'error')
            return route.fulfill({
                status: 500,
                json: { error: 'Catalog unavailable.' },
            });
        return route.continue();
    });
    return { release, requested: first };
}

const skeletons = (scope: Locator) =>
    scope.locator('[data-slot="skeleton"]').filter({ visible: true });

test(
    'the Releases list shows skeleton Edition groups while it loads',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-loading', async (base, page) => {
            const held = await hold(page, `**/api/albums/${albumId}/releases*`);
            await page.goto(`${base}/albums/${albumId}`);
            await held.requested;
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            const busy = releases.locator('[aria-busy="true"]');
            await busy.first().waitFor();
            const status = releases
                .getByRole('status')
                .getByText('Loading releases...');
            await status.waitFor({ state: 'attached' });
            await assertVisuallyHidden(status);
            assert.ok((await skeletons(busy).count()) >= 6);
            assert.equal(await releases.getByRole('listitem').count(), 0);

            held.release('error');
            await releases
                .getByRole('alert')
                .getByText('Catalog unavailable.')
                .waitFor();
            assert.equal(await skeletons(releases).count(), 0);
            assert.equal(await busy.count(), 0);
            await releases.getByRole('button', { name: 'Retry' }).waitFor();
        }),
);

test(
    'the Releases list replaces skeletons with the Releases and announces it',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-loading', async (base, page) => {
            const held = await hold(page, `**/api/albums/${albumId}/releases*`);
            await page.goto(`${base}/albums/${albumId}`);
            await held.requested;
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            await releases
                .getByRole('status')
                .getByText('Loading releases...')
                .waitFor({ state: 'attached' });
            held.release();
            await releases
                .getByRole('region', { name: 'Standard edition', exact: true })
                .waitFor();
            await releases
                .getByRole('status')
                .getByText('Releases loaded.')
                .waitFor({ state: 'attached' });
            assert.equal(
                await releases.getByRole('tabpanel').getAttribute('aria-busy'),
                'false',
            );
            assert.equal(
                await releases.getByText('Loading releases...').count(),
                0,
            );
        }),
);

test(
    'the Editions area and collection buttons show skeletons until membership loads',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-loading', async (base, page) => {
            const held = await hold(
                page,
                `**/api/albums/${albumId}/selections`,
            );
            await page.goto(`${base}/albums/${albumId}`);
            await held.requested;
            const editions = page.getByRole('region', {
                name: 'Editions',
                exact: true,
            });
            await editions.waitFor();
            assert.equal(await editions.getAttribute('aria-busy'), 'true');
            const status = editions
                .getByRole('status')
                .getByText('Loading Editions...');
            await status.waitFor({ state: 'attached' });
            await assertVisuallyHidden(status);
            assert.ok((await skeletons(editions).count()) >= 4);
            // No collection button is there to press before it is ready.
            assert.equal(
                await page
                    .getByRole('button', {
                        name: /^(Add|Remove) .* (to|from) /,
                    })
                    .count(),
                0,
            );
            const hero = page.getByRole('region', { name: 'Album details' });
            assert.ok((await skeletons(hero).count()) >= 2);

            held.release();
            await page
                .getByRole('button', {
                    name: /^(Add|Remove) Album (to|from) Library$/,
                })
                .waitFor();
            assert.equal(await editions.getAttribute('aria-busy'), 'false');
            await editions
                .getByRole('status')
                .getByText('Editions loaded.')
                .waitFor({ state: 'attached' });
            await page
                .getByRole('button', {
                    name: /^(Add|Remove) Album (to|from) Wishlist$/,
                })
                .waitFor();
        }),
);

test(
    'the Release picker shows skeleton rows while the Releases load',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-loading', async (base, page) => {
            await page.goto(`${base}/albums/${albumId}`);
            await page
                .getByRole('region', { name: 'Releases', exact: true })
                .getByRole('region', { name: 'Standard edition', exact: true })
                .waitFor();
            const held = await hold(page, `**/api/albums/${albumId}/releases*`);
            await page.getByLabel('Album actions').click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            const dialog = page.getByRole('dialog');
            const standard = dialog.getByRole('group', {
                name: 'Standard edition',
            });
            await standard
                .getByLabel('Standard edition', { exact: true })
                .check();
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await held.requested;
            const picker = standard.locator('details');
            assert.equal(await picker.getAttribute('aria-busy'), 'true');
            const status = picker
                .getByRole('status')
                .getByText('Loading Releases...');
            await status.waitFor({ state: 'attached' });
            await assertVisuallyHidden(status);
            assert.ok((await skeletons(picker).count()) >= 3);
            assert.equal(await picker.getByRole('checkbox').count(), 0);

            held.release();
            await picker.getByRole('checkbox').first().waitFor();
            assert.equal(await skeletons(picker).count(), 0);
            assert.equal(await picker.getAttribute('aria-busy'), null);
        }),
);

test(
    'a failed picker load replaces its skeleton rows with the error',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-loading', async (base, page) => {
            await page.goto(`${base}/albums/${albumId}`);
            await page
                .getByRole('region', { name: 'Releases', exact: true })
                .getByRole('region', { name: 'Standard edition', exact: true })
                .waitFor();
            const held = await hold(page, `**/api/albums/${albumId}/releases*`);
            await page.getByLabel('Album actions').click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            const dialog = page.getByRole('dialog');
            const standard = dialog.getByRole('group', {
                name: 'Standard edition',
            });
            await standard
                .getByLabel('Standard edition', { exact: true })
                .check();
            await standard
                .getByText('Choose exact Releases', { exact: true })
                .click();
            await held.requested;
            held.release('error');
            await standard.getByRole('alert').waitFor();
            assert.equal(await skeletons(standard).count(), 0);
        }),
);
