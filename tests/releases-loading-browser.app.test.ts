import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { readBoxes } from './support/read-boxes.ts';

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

/** How far below its heading the content of an Album page section starts. */
async function headingDistance(section: Locator, content: string) {
    const [heading, first] = await readBoxes(
        section.getByRole('heading', { level: 2 }),
        section.locator(content).filter({ visible: true }).first(),
    );
    assert.ok(heading && first);
    return Math.round(first.y - heading.y - heading.height);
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
                        name: /^(Add|Remove) .* (to|from) |^(In|On) \w+: (remove|change) /,
                    })
                    .count(),
                0,
            );
            const hero = page.getByRole('region', { name: 'Album details' });
            assert.ok((await skeletons(hero).count()) >= 2);

            // The cards are as far below their heading as the Releases' tabs
            // below theirs, also while they load.
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            await releases
                .getByText('Catalog results may be incomplete')
                .waitFor({ state: 'detached' });
            const sameDistances = async (when: string) => {
                for (const width of [1280, 390]) {
                    await page.setViewportSize({ width, height: 844 });
                    assert.equal(
                        await headingDistance(editions, '.edition-cards'),
                        await headingDistance(releases, '.release-tabs'),
                        `${when}, ${width} wide`,
                    );
                }
            };
            await sameDistances('loading');

            held.release();
            await page
                .getByRole('button', {
                    name: /^(Add Album to Library|In Library: remove Album)$/,
                })
                .waitFor();
            assert.equal(await editions.getAttribute('aria-busy'), 'false');
            await editions
                .getByRole('status')
                .getByText('Editions loaded.')
                .waitFor({ state: 'attached' });
            await sameDistances('loaded');
            await page
                .getByRole('button', {
                    name: /^(Add Album to Wishlist|On Wishlist: change or remove Album wish)$/,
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
            // The rows load where the Releases go: below the format tabs.
            const [tabs, firstRow] = await readBoxes(
                picker.getByRole('tablist', { name: 'Release formats' }),
                skeletons(picker).first(),
            );
            assert.ok(tabs && firstRow && firstRow.y >= tabs.y + tabs.height);

            // Covers load after the rows and show their own skeletons; holding
            // them keeps those skeletons up, so the check below does not
            // depend on how fast the covers arrive.
            const covers = await hold(page, '**/api/releases/*/artwork');
            held.release();
            await picker.getByRole('checkbox').first().waitFor();
            await covers.requested;
            assert.ok((await skeletons(picker).count()) >= 1);
            assert.equal(
                await picker.locator('.release-picker-skeleton').count(),
                0,
            );
            assert.equal(await picker.getAttribute('aria-busy'), null);
            covers.release();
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

test(
    'the Release picker stays inside the dialog on a phone',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-loading', async (base, page) => {
            await page.setViewportSize({ width: 390, height: 844 });
            await page.goto(`${base}/albums/${albumId}`);
            await page
                .getByRole('region', { name: 'Releases', exact: true })
                .getByRole('region', { name: 'Standard edition', exact: true })
                .waitFor();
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
            await standard.getByRole('checkbox').nth(1).waitFor();
            const fits = await standard.evaluate((fieldset) => {
                const dialogBox = fieldset
                    .closest('[role="dialog"]')!
                    .getBoundingClientRect();
                const box = fieldset.getBoundingClientRect();
                return box.right <= dialogBox.right + 1;
            });
            assert.ok(fits);
        }),
);

test(
    'skeleton Release rows size and place their buttons like the real ones',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-loading', async (base, page) => {
            const held = await hold(page, `**/api/albums/${albumId}/releases*`);
            await page.goto(`${base}/albums/${albumId}`);
            await held.requested;
            const row = page
                .getByRole('region', { name: 'Releases', exact: true })
                .locator('.release-row')
                .first();
            await row.waitFor();
            /** The boxes of the row's visible placeholders, in their order. */
            const marks = () =>
                row.evaluate((element) =>
                    [...element.querySelectorAll('[data-slot="skeleton"]')]
                        .filter((mark) => mark.checkVisibility())
                        .map((mark) => {
                            const { left, top, right, bottom, width, height } =
                                mark.getBoundingClientRect();
                            return { left, top, right, bottom, width, height };
                        }),
                );
            const button = (await marks())[2];
            assert.ok(button);
            assert.ok(Math.abs(button.height - 2.1 * 16) <= 1);
            assert.ok(button.width >= 5 * 16);

            // Narrow rows show the ⋯ with two squares below it, beside the
            // title and its metadata line.
            for (const width of [768, 390]) {
                await page.setViewportSize({ width, height: 844 });
                const boxes = await marks();
                const [, title, menu, library, wishlist, line] = boxes;
                const where = `${width}: ${JSON.stringify(boxes)}`;
                assert.ok(title && menu && library && wishlist && line, where);
                assert.ok(title.right <= library.left, where);
                assert.ok(menu.bottom <= library.top, where);
                assert.ok(library.bottom <= wishlist.top, where);
                for (const square of [library, wishlist]) {
                    assert.ok(Math.abs(square.width - 32) <= 1, where);
                    assert.ok(Math.abs(square.height - 32) <= 1, where);
                }
                assert.ok(line.right <= library.left, where);
                // The metadata line sits right under the title.
                assert.ok(line.top >= title.bottom, where);
                assert.ok(line.top - title.bottom < 24, where);
            }
            held.release();
        }),
);
