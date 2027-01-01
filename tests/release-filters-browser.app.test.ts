import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { fitsWindow } from './support/fits-window.ts';
import { heldRequests } from './support/held-requests.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';
import { chip, chipNames, releaseFilters } from './support/release-filters.ts';

// A demo Library Album with nine Releases that differ in all four details.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';

type Release = {
    date: string | null;
    packaging: string | null;
    trackCount: number | null;
    discs: unknown;
    country: string | null;
    releaseEvents: { country: string | null; date: string | null }[] | null;
};
type ReleasePage = {
    releases: Release[];
    nextOffset: number | null;
    fresh: boolean;
};

/** More countries for the Releases, so that the filter has over ten values. */
const moreCountries = [
    ['GS', 'VC', 'AR'],
    ['JP', 'BR', 'CA'],
    [],
    ['JP', 'DK', 'FI'],
    ['FR', 'GR', 'HK'],
    ['IE', 'IT', 'MX'],
    ['NL', 'NO', 'NZ'],
    ['GB', 'PL', 'PT'],
    ['SE', 'ES', 'ZA'],
];
const addCountries = ({ releases }: ReleasePage) => {
    for (const [index, release] of releases.entries())
        release.releaseEvents = [
            ...(release.releaseEvents ?? []),
            ...(moreCountries[index] ?? []).map((country) => ({
                country,
                date: null,
            })),
        ];
};

/** Gives the Releases the same details, apart from those in `but`. */
const alike =
    (...but: (keyof Release)[]) =>
    ({ releases }: ReleasePage) => {
        const details = {
            packaging: 'Jewel Case',
            trackCount: 10,
            discs: null,
            country: 'GB',
            releaseEvents: null,
        };
        for (const release of releases)
            for (const [key, value] of Object.entries(details))
                if (!but.includes(key as keyof Release))
                    Object.assign(release, { [key]: value });
    };

/** Opens the Album, with its Releases changed by `change`. */
async function openAlbum(
    page: Page,
    base: string,
    change?: (body: ReleasePage) => void,
) {
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    const path = `**/api/albums/${noJacketRequired}/releases*`;
    await page.unroute(path);
    if (change)
        await page.route(path, async (route) => {
            const response = await route.fetch();
            const body = (await response.json()) as ReleasePage;
            change(body);
            await route.fulfill({ response, json: body });
        });
    await page.goto(`${base}/albums/${noJacketRequired}`);
    await page.locator('.release-row').first().waitFor();
    return releaseFilters(page);
}

async function expectEqual<T>(read: () => Promise<T>, expected: T) {
    assert.deepEqual(
        await readUntil(read, (value) => isDeepStrictEqual(value, expected)),
        expected,
    );
}

const expectRows = (rows: Locator, count: number) =>
    expectEqual(() => rows.count(), count);

const announced = (releases: Locator, text: string) =>
    releases
        .getByRole('status')
        .getByText(text, { exact: true })
        .waitFor({ state: 'attached' });

const hasFocus = (locator: Locator) =>
    expectEqual(
        () => locator.evaluate((element) => element === document.activeElement),
        true,
    );

/** The list is shown before its opening animation starts, without transitions. */
const opening = (list: Locator) =>
    expectEqual(
        () =>
            list.evaluate((element) =>
                element.hasAttribute('data-starting-style'),
            ),
        false,
    );

test(
    'the filters narrow the Releases together with the Format tab, and say how many are left',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-filters', async (base, page) => {
            const { releases, bar, list, filter, clear, tab, rows, choose } =
                await openAlbum(page, base);
            await filter('Country').waitFor();
            assert.deepEqual(
                await bar
                    .getByRole('button')
                    .evaluateAll((buttons) =>
                        buttons.map(
                            (button) => button.ariaLabel ?? button.textContent,
                        ),
                    ),
                ['Packaging', 'Discs', 'Tracks', 'Country', 'Clear filters'],
            );
            assert.equal(await clear.getAttribute('aria-disabled'), 'true');
            // They replace the text field and the sort.
            assert.equal(await releases.getByRole('searchbox').count(), 0);
            assert.equal(await releases.getByRole('combobox').count(), 0);
            await expectRows(rows, 9);
            // Newest first in each Edition.
            assert.deepEqual(
                await releases
                    .getByRole('list', { name: 'Standard edition Releases' })
                    .locator('time')
                    .evaluateAll((times) =>
                        times.map((time) => time.getAttribute('datetime')),
                    ),
                ['2020-10-09', '2016-04-15', '1985-01-25', '1985'],
            );

            // Each filter's values, the absences and "Unknown" last.
            for (const [title, values] of [
                [
                    'Packaging',
                    [
                        'Cardboard/Paper Sleeve, 2 Releases',
                        'Jewel Case, 2 Releases',
                        'Digipak, 1 Release',
                        'No packaging, 2 Releases',
                        'Unknown, 2 Releases',
                    ],
                ],
                [
                    'Discs',
                    [
                        '1 disc, 6 Releases',
                        '2 discs, 1 Release',
                        'Digital (no disc count), 2 Releases',
                    ],
                ],
                [
                    'Tracks',
                    [
                        '10 tracks, 4 Releases',
                        '11 tracks, 3 Releases',
                        '24 tracks, 2 Releases',
                    ],
                ],
                [
                    'Country',
                    [
                        'United States, 4 Releases',
                        'Europe, 3 Releases',
                        'Australia, 1 Release',
                        'Germany, 1 Release',
                        'United Kingdom, 1 Release',
                        'Worldwide, 1 Release',
                    ],
                ],
            ] as const) {
                // Another list closes as this one opens.
                await filter(title).click();
                await expectEqual(() => page.getByRole('dialog').count(), 1);
                assert.deepEqual(await chipNames(list(title)), values);
                assert.equal(
                    await list(title).getByRole('searchbox').count(),
                    0,
                );
            }

            // A choice applies at once, and the list stays open.
            await chip(list('Country'), 'Europe').click();
            await expectRows(rows, 3);
            await announced(releases, '3 Releases shown.');
            await chip(list('Country'), 'Germany').click();
            await expectRows(rows, 4);
            await announced(releases, '4 Releases shown.');
            assert.equal(
                await chip(list('Country'), 'Europe').getAttribute(
                    'aria-pressed',
                ),
                'true',
            );
            await list('Country').getByRole('button', { name: 'Done' }).click();
            await list('Country').waitFor({ state: 'detached' });
            await bar
                .getByRole('button', { name: 'Country, 2 chosen', exact: true })
                .waitFor();
            assert.equal(
                await filter('Country')
                    .locator('[data-slot="release-filter-count"]')
                    .innerText(),
                '2',
            );

            // Another filter has to match too. Its counts are those of all the
            // Releases, whatever the others leave.
            await filter('Packaging').click();
            assert.deepEqual((await chipNames(list('Packaging'))).slice(0, 2), [
                'Cardboard/Paper Sleeve, 2 Releases',
                'Jewel Case, 2 Releases',
            ]);
            await chip(list('Packaging'), 'Jewel Case').click();
            await expectRows(rows, 1);
            await announced(releases, '1 Release shown.');
            await page.keyboard.press('Escape');

            // So does the Format tab, which "Clear filters" leaves alone.
            await tab('Vinyl/LP').click();
            const noMatch = 'No Releases match these filters.';
            await releases
                .locator('[data-slot="no-releases-shown"]')
                .getByText(noMatch, { exact: true })
                .waitFor();
            await announced(releases, noMatch);
            await releases
                .locator('[data-slot="no-releases-shown"]')
                .getByRole('button', { name: 'Clear filters' })
                .click();
            await expectRows(rows, 4);
            await announced(releases, '4 Releases shown.');
            assert.equal(
                await tab('Vinyl/LP').getAttribute('aria-selected'),
                'true',
            );
            // The button went, so the Releases have its focus.
            await hasFocus(releases.getByRole('tabpanel'));

            // Without a filter, the message names the Format.
            await tab('Cassette').click();
            await releases
                .getByRole('status')
                .getByText('No Cassette Releases.', { exact: true })
                .waitFor({ state: 'attached' });
            assert.equal(
                await releases
                    .locator('[data-slot="no-releases-shown"]')
                    .getByRole('button')
                    .count(),
                0,
            );
            await tab('All').click();

            // The bar's "Clear" clears every filter and keeps the focus; that
            // of a list clears only its own.
            await choose('Discs', '2 discs', 'Digital (no disc count)');
            await choose('Tracks', '24 tracks');
            await expectRows(rows, 2);
            await filter('Tracks').click();
            await list('Tracks').getByRole('button', { name: 'Clear' }).click();
            await hasFocus(
                list('Tracks').getByRole('button', { name: 'Done' }),
            );
            assert.equal(
                await list('Tracks')
                    .getByRole('button', { name: 'Clear' })
                    .count(),
                0,
            );
            await expectRows(rows, 3);
            await page.keyboard.press('Escape');
            await clear.click();
            await expectRows(rows, 9);
            await expectEqual(
                () => clear.getAttribute('aria-disabled'),
                'true',
            );
            await hasFocus(clear);
        }),
);

test(
    'a filter shows only when the Releases differ in its detail, while it is used or while more load',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-filters-shown', async (base, page) => {
            const { bar } = await openAlbum(page, base, alike());
            assert.equal(await bar.count(), 0);

            const one = await openAlbum(page, base, alike('packaging'));
            await one.filter('Packaging').waitFor();
            assert.equal(await one.bar.getByRole('button').count(), 2);

            // The stored Releases differ, and those that the catalog then gives
            // instead do not.
            const held = heldRequests();
            const path = `**/api/albums/${noJacketRequired}/releases*`;
            await page.unroute(path);
            await page.route(path, async (route) => {
                const offset = new URL(route.request().url()).searchParams.get(
                    'offset',
                );
                const response = await route.fetch({
                    method: 'GET',
                    url: route.request().url().replace(/\?.*$/u, '?offset=0'),
                });
                const body = (await response.json()) as ReleasePage;
                if (route.request().method() === 'GET') body.fresh = false;
                else {
                    await held.hold();
                    alike()(body);
                    if (offset === '0') body.nextOffset = 9;
                }
                await route.fulfill({ response, json: body });
            });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const loading = releaseFilters(page);
            await loading.choose('Country', 'Worldwide');
            await expectRows(loading.rows, 1);
            await held.held();
            held.releaseNext();
            // No Release is of that country any more, but all filters stay.
            await expectRows(loading.rows, 0);
            await held.held();
            assert.equal(await loading.bar.getByRole('button').count(), 5);
            held.releaseNext();
            // Only the used one stays once they have loaded.
            await expectEqual(() => loading.bar.getByRole('button').count(), 2);
            await loading.filter('Country').click();
            assert.deepEqual(await chipNames(loading.list('Country')), [
                'United Kingdom, 9 Releases',
                'Worldwide, 0 Releases',
            ]);
            await chip(loading.list('Country'), 'Worldwide').click();
            await loading.bar.waitFor({ state: 'detached' });
            await expectRows(loading.rows, 9);
        }),
);

test(
    'the bar stands beside the Format tabs or is one line, and a choice never changes its width',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-filters-bar', async (base, page) => {
            const { releases, bar, filter, clear, choose } = await openAlbum(
                page,
                base,
                addCountries,
            );
            await filter('Country').waitFor();
            await page.evaluate(() => document.fonts.ready.then(() => null));
            const controls = bar.getByRole('button');
            /** The bar at each width, after the checks that hold at all. */
            const measure = async (state: string) => {
                const widths: number[] = [];
                for (const width of [
                    1280, 1024, 768, 480, 390, 384, 375, 360,
                ]) {
                    await page.setViewportSize({ width, height: 844 });
                    const at = `${state} at ${width}`;
                    assert.ok(await fitsWindow(page), at);
                    const [tabs, whole, ...buttons] = await readBoxes(
                        releases.getByRole('tablist'),
                        bar,
                        ...(await controls.all()),
                    );
                    assert.ok(tabs && whole, at);
                    assert.equal(buttons.length, 5, at);
                    if (width === 1280)
                        assert.ok(whole.x > tabs.x + tabs.width, at);
                    else if (width < 1024) {
                        assert.ok(whole.y >= tabs.y + tabs.height, at);
                        assert.ok(Math.abs(whole.x - tabs.x) < 1, at);
                    }
                    let end = whole.x;
                    for (const button of buttons) {
                        assert.ok(button, at);
                        // One line, each to the right of the one before it.
                        assert.ok(button.x >= end, at);
                        end = button.x + button.width;
                        assert.ok(
                            button.width >= 24 && button.height >= 24,
                            at,
                        );
                        assert.ok(
                            button.y >= whole.y &&
                                button.y + button.height <=
                                    whole.y + whole.height,
                            at,
                        );
                    }
                    assert.ok(end <= whole.x + whole.width, at);
                    assert.ok(whole.height < 50, at);
                    // Text comes out a little wider on other systems, so a line
                    // that fits exactly would break there.
                    const used = buttons.reduce(
                        (sum, button) => sum + button!.width,
                        // The gaps, and the bar's padding and border.
                        4 * 2 + 2 * 4.2,
                    );
                    if (width < 480)
                        assert.ok(
                            whole.width - used >= 5,
                            `${at}: ${whole.width - used}px to spare`,
                        );
                    widths.push(whole.width);
                }
                await page.setViewportSize({ width: 1280, height: 844 });
                return widths;
            };
            const nothing = await measure('nothing chosen');
            await choose('Packaging', 'Jewel Case');
            await choose('Discs', '1 disc', '2 discs');
            await filter('Country').click();
            const countries = releaseFilters(page).list('Country');
            for (const name of (await chipNames(countries)).slice(0, 12))
                await countries
                    .getByRole('button', { name: name!, exact: true })
                    .click();
            await page.keyboard.press('Escape');
            await bar
                .getByRole('button', { name: 'Country, 12 chosen' })
                .waitFor();
            const many = await measure('many chosen');
            for (const [index, width] of many.entries())
                assert.ok(Math.abs(width - nothing[index]!) < 0.5);

            // Enlarged text may break the line, and nothing leaves the page.
            await page.addStyleTag({ content: 'html { font-size: 32px }' });
            for (const width of [1280, 640, 390, 320]) {
                await page.setViewportSize({ width, height: 844 });
                assert.ok(await fitsWindow(page), `enlarged at ${width}`);
                const [whole, last] = await readBoxes(bar, clear);
                assert.ok(whole && last);
                assert.ok(last.x + last.width <= whole.x + whole.width);
            }
            await filter('Country').click();
            await countries.waitFor();
            await expectEqual(
                () =>
                    countries.evaluate((element) => {
                        const box = element.getBoundingClientRect();
                        return box.left >= 0 && box.right <= innerWidth;
                    }),
                true,
            );
        }),
);

test(
    'a list with more than ten values can be searched, and keeps to the room there is',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-filters-search', async (base, page) => {
            const { list, filter, rows } = await openAlbum(
                page,
                base,
                addCountries,
            );
            const countries = list('Country');
            const search = countries.getByRole('searchbox', {
                name: 'Find a country',
            });
            await filter('Country').click();
            await hasFocus(search);
            assert.equal(
                await search.getAttribute('placeholder'),
                'Find a country',
            );
            const all = await chipNames(countries);
            assert.equal(all.length, 28);
            assert.deepEqual(all.slice(0, 6), [
                'United States, 4 Releases',
                'Europe, 3 Releases',
                'Japan, 2 Releases',
                'United Kingdom, 2 Releases',
                'Argentina, 1 Release',
                'Australia, 1 Release',
            ]);

            /** The list has its size once its opening animation has ended. */
            const settled = async () => {
                await opening(countries);
                await countries.evaluate((element) =>
                    Promise.all(
                        element
                            .getAnimations()
                            .map(({ finished }) => finished.catch(() => null)),
                    ).then(() => null),
                );
            };
            await settled();
            await search.fill(' UNITED');
            await expectEqual(
                () => chipNames(countries),
                ['United States, 4 Releases', 'United Kingdom, 2 Releases'],
            );
            // Choosing one moves no chip and keeps its size.
            const united = ['United States', 'United Kingdom'].map((name) =>
                chip(countries, name),
            );
            const before = await readBoxes(united[0]!, united[1]!);
            await united[0]!.click();
            await expectRows(rows, 4);
            assert.deepEqual(await readBoxes(united[0]!, united[1]!), before);

            await search.fill('zz');
            await countries
                .getByRole('status')
                .getByText('No country matches “zz”.', { exact: true })
                .waitFor();
            assert.deepEqual(await chipNames(countries), []);
            // What was chosen stays, and the field is empty the next time.
            await countries.getByRole('button', { name: 'Done' }).click();
            await countries.waitFor({ state: 'detached' });
            await expectRows(rows, 4);
            await filter('Country').click();
            assert.equal(await search.inputValue(), '');
            assert.deepEqual(await chipNames(countries), all);
            await page.keyboard.press('Escape');
            await countries.waitFor({ state: 'detached' });

            /** Opens the list with its button at `y`, and measures it. */
            const openAt = async (y: number) => {
                await filter('Country').evaluate((button, top) => {
                    scrollBy(0, button.getBoundingClientRect().top - top);
                }, y);
                await filter('Country').click();
                await countries.waitFor();
                return placed();
            };
            const placed = async () => {
                await settled();
                const [popup, button, field, bar] = await readBoxes(
                    countries,
                    filter('Country'),
                    search,
                    page.getByRole('navigation', { name: 'Main navigation' }),
                );
                assert.ok(popup && button && field && bar);
                return {
                    top: popup.y,
                    bottom: popup.y + popup.height,
                    left: popup.x,
                    right: popup.x + popup.width,
                    field: field.y,
                    button,
                    bar: bar.y,
                };
            };
            for (const width of [390, 360]) {
                await page.setViewportSize({ width, height: 844 });
                const below = await openAt(150);
                assert.ok(below.top >= below.button.y + below.button.height);
                assert.ok(below.bottom <= below.bar - 8);
                assert.ok(below.left >= 11.5 && below.right <= width - 11.5);
                await page.keyboard.press('Escape');
                await countries.waitFor({ state: 'detached' });

                const above = await openAt(600);
                assert.ok(above.bottom <= above.button.y, 'above the button');
                assert.ok(above.top >= 11.5);
                // The field stays where it is while a search narrows the list.
                await search.fill('zz');
                await countries.getByText('No country matches').waitFor();
                assert.equal((await placed()).field, above.field);
                await page.keyboard.press('Escape');
                await countries.waitFor({ state: 'detached' });
            }

            // Where it fits neither below nor above, the values take less room.
            await page.setViewportSize({ width: 1280, height: 600 });
            const low = await openAt(260);
            assert.ok(
                low.bottom <= low.button.y ||
                    low.top >= low.button.y + low.button.height,
                'not beside the button',
            );
            assert.ok(low.top >= 11.5 && low.bottom <= 588.5);
            const [done] = await readBoxes(
                countries.getByRole('button', { name: 'Done' }),
            );
            assert.ok(done && done.y + done.height <= low.bottom);
        }),
);

test(
    'the filters work by keyboard and touch, and move only where motion is welcome',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-filters-keys', async (base, page) => {
            const { list, filter, rows, clear } = await openAlbum(page, base);
            const discs = list('Discs');
            await filter('Packaging').focus();
            await page.keyboard.press('Tab');
            await hasFocus(filter('Discs'));
            assert.equal(
                await filter('Discs').getAttribute('aria-expanded'),
                'false',
            );
            await page.keyboard.press('Enter');
            await hasFocus(chip(discs, '1 disc'));
            // The chips wrap into rows, so Up and Down go through them too.
            const scrolled = () =>
                page.evaluate(() => [
                    window.scrollY,
                    document.documentElement.scrollHeight > window.innerHeight,
                ]);
            const [scrollY, scrollable] = await scrolled();
            assert.ok(scrollable, 'the page could scroll');
            for (const [key, value] of [
                ['ArrowDown', '2 discs'],
                ['ArrowDown', 'Digital (no disc count)'],
                ['ArrowDown', '1 disc'],
                ['ArrowUp', 'Digital (no disc count)'],
                ['ArrowUp', '2 discs'],
                ['ArrowLeft', '1 disc'],
                ['ArrowRight', '2 discs'],
            ] as const) {
                await page.keyboard.press(key);
                await hasFocus(chip(discs, value));
            }
            assert.deepEqual(await scrolled(), [scrollY, true]);
            await page.keyboard.press('Space');
            await expectRows(rows, 1);
            await page.keyboard.press('End');
            await hasFocus(chip(discs, 'Digital (no disc count)'));
            await page.keyboard.press('Enter');
            await expectRows(rows, 3);
            // The chips are one stop, so the buttons after them are near.
            await page.keyboard.press('Tab');
            await hasFocus(discs.getByRole('button', { name: 'Clear' }));
            await page.keyboard.press('Tab');
            await hasFocus(discs.getByRole('button', { name: 'Done' }));
            await page.keyboard.press('Enter');
            await discs.waitFor({ state: 'detached' });
            await hasFocus(filter('Discs'));
            await page.keyboard.press('Enter');
            await discs.waitFor();
            await page.keyboard.press('Escape');
            await discs.waitFor({ state: 'detached' });
            await hasFocus(filter('Discs'));
            await clear.focus();
            await page.keyboard.press('Enter');
            await expectRows(rows, 9);
            await hasFocus(clear);

            const motion = async () => {
                await filter('Discs').click();
                await opening(discs);
                const style = await discs.evaluate((element) => {
                    const { transitionProperty, transitionDuration } =
                        getComputedStyle(element);
                    return [transitionProperty, transitionDuration];
                });
                await page.keyboard.press('Escape');
                await discs.waitFor({ state: 'detached' });
                return style;
            };
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            assert.deepEqual(await motion(), ['opacity, scale', '0.15s']);
            await page.emulateMedia({ reducedMotion: 'reduce' });
            assert.equal((await motion())[1], '0s');

            const context = await page
                .context()
                .browser()!
                .newContext({
                    hasTouch: true,
                    isMobile: true,
                    viewport: { width: 390, height: 844 },
                });
            const phone = await context.newPage();
            const touch = await openAlbum(phone, base, addCountries);
            await touch.filter('Country').tap();
            const countries = touch.list('Country');
            await countries.waitFor();
            // The list has the focus, not its field, whose keyboard would open.
            await hasFocus(countries);
            await chip(countries, 'Japan').tap();
            await expectRows(touch.rows, 2);
            await countries.getByRole('button', { name: 'Done' }).tap();
            await countries.waitFor({ state: 'detached' });
            await context.close();
        }),
);
