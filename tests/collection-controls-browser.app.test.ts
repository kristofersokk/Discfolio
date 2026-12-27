import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page, Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { fitsWindow } from './support/fits-window.ts';
import { heldRequests } from './support/held-requests.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';
import { textStart } from './support/text-start.ts';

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
    const names = [
        'pills',
        'filter label',
        'filter',
        'sort label',
        'sort',
        'format label',
    ];
    const [panel, ...boxes] = await readBoxes(
        page.locator('[data-slot="collection-controls"]'),
        page.getByRole('tablist', { name: 'Format' }),
        page.getByText(filterName, { exact: true }),
        page.getByRole('searchbox', { name: filterName, exact: true }),
        page.getByText('Sort by', { exact: true }),
        page.getByRole('combobox', { name: 'Sort by', exact: true }),
        page.getByText('Format', { exact: true }),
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
    const [pills, filterLabel, filter, sortLabel, sort, formatLabel] = found;
    assert.ok(pills && filter && sort);
    assert.ok(filterLabel && sortLabel && formatLabel);
    assert.ok(
        filter.width >= smallestFilter,
        `${where}: the filter is ${filter.width} px wide`,
    );
    assert.ok(
        sort.width >= smallestSort,
        `${where}: the sort is ${sort.width} px wide`,
    );
    if (filter.x >= pills.x + pills.width) {
        // Equal boxes of one text style have equal baselines.
        for (const label of [filterLabel, sortLabel])
            for (const side of ['y', 'height'] as const)
                assert.ok(
                    Math.abs(formatLabel[side] - label[side]) < 0.5,
                    `${where}: label ${side} ${formatLabel[side]} and ${label[side]}`,
                );
        return 'one row';
    }
    return sort.x >= filter.x + filter.width ? 'fields below' : 'stacked';
}

const loads = [
    { path: '/', name: 'Library card', unknown: false },
    { path: '/', name: 'Library card of unknown format', unknown: true },
    { path: '/wishlist', name: 'Wishlist card', unknown: false },
];

/** Holds a list back, and compares the first card's box before and after it arrives. */
async function assertCardStays(
    page: Page,
    url: string,
    unknown: boolean,
    where: string,
) {
    const requests = heldRequests();
    const album = {
        id: '10000000-0000-4000-8000-000000000001',
        title: 'An Album',
        artist: 'An Artist',
        year: '2000',
        credits: [],
        dateAdded: null,
        formats: ['cd'],
    };
    const handler = async (route: Route) => {
        await requests.hold();
        await route.fulfill({
            json: [
                route.request().url().endsWith('/api/library')
                    ? { ...album, hasUnknownFormat: unknown }
                    : album,
            ],
        });
    };
    const lists = /\/api\/(library|wishlist)$/u;
    await page.route(lists, handler);
    try {
        await page.goto(url);
        await requests.held();
        const placeholder = page
            .locator('main [aria-busy="true"]')
            .getByRole('listitem', { includeHidden: true })
            .first();
        await placeholder.waitFor();
        await settle(page);
        const [loading] = await readBoxes(placeholder);
        const card = page
            .getByRole('list', { name: /^(Library|Wishlist) albums$/u })
            .getByRole('listitem');
        const count = await readUntil(
            () => {
                requests.releaseAll();
                return card.count();
            },
            (cards) => cards === 1,
        );
        assert.equal(count, 1, `${where}: the list did not arrive`);
        const [arrived] = await readBoxes(card);
        assert.ok(loading && arrived);
        for (const side of ['x', 'y', 'width'] as const)
            assert.ok(
                Math.abs(loading[side] - arrived[side]) < 0.5,
                `${where}: ${side} goes from ${loading[side]} to ${arrived[side]}`,
            );
    } finally {
        requests.releaseAll();
        await page.unroute(lists, handler);
    }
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

            for (const { path, name, unknown } of loads)
                for (const expanded of [true, false])
                    await t.test(
                        `the first ${name} stays in place when the list arrives, with the sidebar ${expanded ? 'expanded' : 'collapsed'}`,
                        async () => {
                            await page.setViewportSize({
                                width: 1280,
                                height: 900,
                            });
                            await page.goto(`${base}${path}`);
                            await setSidebar(page, expanded);
                            // Room for the Unknown pill comes from the visit
                            // before, and only 768 px needs it.
                            for (const width of [390, 768, 1280]) {
                                await page.setViewportSize({
                                    width,
                                    height: 900,
                                });
                                await assertCardStays(
                                    page,
                                    `${base}${path}`,
                                    unknown,
                                    `${name} at ${width}`,
                                );
                            }
                        },
                    );

            await t.test(
                'the sort text starts as far in as the filter text',
                async () => {
                    // Below each other, the fields begin at the same pixel. Beside
                    // each other, rounding may put their texts a pixel apart.
                    await page.setViewportSize({ width: 390, height: 900 });
                    await page.goto(base);
                    const filter = page.getByRole('searchbox');
                    await filter.fill('Album title');
                    const sort = page.getByRole('combobox', {
                        name: 'Sort by',
                    });
                    assert.equal(
                        await sort.evaluate(
                            (element: HTMLSelectElement) =>
                                element.selectedOptions[0]?.text,
                        ),
                        'Album title',
                    );
                    await sort.focus();
                    await sort.blur();
                    assert.equal(
                        await textStart(sort),
                        await textStart(filter),
                    );
                },
            );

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
