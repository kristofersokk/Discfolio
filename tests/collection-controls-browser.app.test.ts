import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { fitsWindow } from './support/fits-window.ts';
import { readBoxes } from './support/read-boxes.ts';

type Box = { x: number; y: number; width: number; height: number };

/** Room for the placeholder, and for the longest sort option and its arrow. */
const smallestFilter = 190;
const smallestSort = 131;

const lists = [
    { path: '/', filter: 'Filter Library' },
    { path: '/wishlist', filter: 'Filter Wishlist' },
];

async function setSidebar(page: Page, expanded: boolean) {
    const toggle = (state: boolean) =>
        page.getByRole('button', {
            name: 'Sidebar',
            exact: true,
            expanded: state,
        });
    await toggle(true).or(toggle(false)).waitFor();
    if (await toggle(!expanded).count()) await toggle(!expanded).click();
    await toggle(expanded).waitFor();
}

/** Waits until the sidebar has its width, so the controls have theirs. */
async function settle(page: Page) {
    await page.locator('[data-slot="sidebar"]').evaluate(async (element) => {
        await Promise.all(
            element.getAnimations().map((animation) => animation.finished),
        );
    });
}

const overlap = (a: Box, b: Box) =>
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;

/**
 * Checks that every control and label lies inside the panel, off the others,
 * and wide enough to use, and says how the controls are placed.
 */
async function readLayout(page: Page, filterName: string, where: string) {
    assert.equal(await fitsWindow(page), true, `${where}: the page scrolls`);
    await settle(page);
    const names = ['pills', 'filter label', 'filter', 'sort label', 'sort'];
    const [panel, ...boxes] = await readBoxes(
        page.locator('[data-slot="collection-controls"]'),
        page.getByRole('tablist', { name: 'Format' }),
        page.getByText(filterName, { exact: true }),
        page.getByRole('searchbox', { name: filterName, exact: true }),
        page.getByText('Sort by', { exact: true }),
        page.getByRole('combobox', { name: 'Sort by', exact: true }),
    );
    assert.ok(panel);
    const found = boxes.map((box, index) => {
        assert.ok(box, `${where}: no ${names[index]}`);
        return box;
    });
    for (const [index, box] of found.entries()) {
        assert.ok(
            box.x >= panel.x &&
                box.y >= panel.y &&
                box.x + box.width <= panel.x + panel.width &&
                box.y + box.height <= panel.y + panel.height,
            `${where}: the ${names[index]} leaves the panel`,
        );
        for (const [other, otherBox] of found.entries())
            assert.ok(
                other <= index || !overlap(box, otherBox),
                `${where}: the ${names[index]} overlaps the ${names[other]}`,
            );
    }
    const [pills, , filter, , sort] = found;
    assert.ok(pills && filter && sort);
    assert.ok(
        filter.width >= smallestFilter,
        `${where}: the filter is ${filter.width} px wide`,
    );
    assert.ok(
        sort.width >= smallestSort,
        `${where}: the sort is ${sort.width} px wide`,
    );
    if (filter.x >= pills.x + pills.width) return 'one row';
    return sort.x >= filter.x + filter.width ? 'fields below' : 'stacked';
}

test(
    'the Library and Wishlist controls fit at any width',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('collection-controls', async (base, page) => {
            for (const { path, filter } of lists)
                for (const expanded of [true, false]) {
                    const state = `${path} with the sidebar ${expanded ? 'expanded' : 'collapsed'}`;
                    await t.test(state, async () => {
                        await page.setViewportSize({
                            width: 1280,
                            height: 900,
                        });
                        await page.goto(`${base}${path}`);
                        await setSidebar(page, expanded);
                        await page.getByRole('searchbox').waitFor();
                        const layouts: Record<number, string> = {};
                        for (const width of [
                            320, 390, 640, 768, 900, 1024, 1120, 1200, 1280,
                            1920,
                        ]) {
                            await page.setViewportSize({ width, height: 900 });
                            layouts[width] = await readLayout(
                                page,
                                filter,
                                `${state} at ${width}`,
                            );
                        }
                        const wide = expanded ? 'fields below' : 'one row';
                        assert.deepEqual(layouts, {
                            320: 'stacked',
                            390: 'stacked',
                            640: 'fields below',
                            768: 'fields below',
                            900: 'fields below',
                            1024: 'fields below',
                            1120: wide,
                            1200: wide,
                            1280: 'one row',
                            1920: 'one row',
                        });
                    });
                }

            await t.test('larger text gets the room it needs', async () => {
                await page.setViewportSize({ width: 1280, height: 900 });
                await page.goto(base);
                await setSidebar(page, true);
                await page.addStyleTag({ content: 'html { font-size: 32px }' });
                assert.equal(
                    await readLayout(page, 'Filter Library', '32 px text'),
                    'stacked',
                );
            });
        }),
);
