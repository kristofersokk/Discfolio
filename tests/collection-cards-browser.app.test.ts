import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page, Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { nextFrames } from './support/next-frames.ts';
import { readBoxes } from './support/read-boxes.ts';

const id = (number: number) =>
    `10000000-0000-4000-8000-${String(number).padStart(12, '0')}`;

const longTitle =
    'A Very Long Album Title That Goes On For Many More Words Than Two Lines Of A Card Can Ever Hold';

/** An unlinked Artist, a linked one, and an Album with both of them. */
const unlinked = { id: null, name: 'Guest Singer', joinPhrase: '' };
const linked = { id: id(90), name: 'Known Band', joinPhrase: '' };

function album(number: number, title: string) {
    return {
        id: id(number),
        title,
        artist: 'Known Band',
        year: '2000',
        credits: [linked],
        dateAdded: null,
    };
}

const library = [
    {
        ...album(1, longTitle),
        artist: 'Known Band & Guest Singer',
        credits: [{ ...linked, joinPhrase: ' & ' }, unlinked],
        formats: ['cd', 'vinyl'],
        hasUnknownFormat: false,
    },
    { ...album(2, 'B Short'), formats: [], hasUnknownFormat: true },
    {
        ...album(2, 'B Short'),
        editionId: id(100),
        editionName: 'Deluxe',
        formats: ['digital'],
        hasUnknownFormat: true,
    },
];
const wishlist = [
    { ...album(1, longTitle), formats: ['cd', 'vinyl'] },
    { ...album(2, 'B Short'), formats: [] },
];

async function openList(
    page: Page,
    base: string,
    list: 'library' | 'wishlist',
) {
    await page.goto(list === 'library' ? base : `${base}/wishlist`);
    const cards = page
        .getByRole('list', {
            name: list === 'library' ? 'Library albums' : 'Wishlist albums',
        })
        .getByRole('listitem');
    await cards.nth(1).waitFor();
    return cards;
}

const lines = (locator: Locator) => locator.locator('> div').allInnerTexts();
/**
 * For each line of details, whether it wraps and whether its dot is on one
 * line with everything after it.
 */
const dots = (details: Locator) =>
    details.evaluateAll((elements) =>
        elements.map((element) => {
            const walker = document.createTreeWalker(
                element,
                NodeFilter.SHOW_TEXT,
            );
            const tops: number[] = [];
            let text = '';
            while (walker.nextNode()) {
                const node = walker.currentNode;
                const value = node.textContent ?? '';
                for (let index = 0; index < value.length; index++) {
                    const range = document.createRange();
                    range.setStart(node, index);
                    range.setEnd(node, index + 1);
                    tops.push(range.getBoundingClientRect().top);
                }
                text += value;
            }
            return {
                text,
                wraps: tops[0] !== tops.at(-1),
                together: tops[text.indexOf('·')] === tops.at(-1),
            };
        }),
    );
const editions = (card: Locator) => card.locator('[data-slot="card-editions"]');
const underline = (locator: Locator) =>
    locator.evaluate((element) => getComputedStyle(element).textDecorationLine);

/**
 * Both Artist names look like the text around them, and the linked one gets
 * its underline from the pointer and from keyboard focus.
 */
async function assertArtistNames(page: Page, card: Locator) {
    const link = card.getByRole('link', { name: 'Known Band', exact: true });
    assert.equal(
        await card
            .getByRole('link', { name: 'Guest Singer', exact: true })
            .count(),
        0,
    );
    await page.mouse.move(0, 0);
    const [linkColor, textColor] = await link.evaluate((element) => [
        getComputedStyle(element).color,
        getComputedStyle(element.parentElement!).color,
    ]);
    assert.equal(linkColor, textColor);
    assert.equal(await underline(link), 'none');
    await link.hover();
    assert.equal(await underline(link), 'underline');
    await page.mouse.move(0, 0);
    assert.equal(await underline(link), 'none');
    await page.keyboard.press('Tab');
    await link.focus();
    assert.equal(await underline(link), 'underline');
}

test(
    'Library and Wishlist cards are even and show Edition and Format',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('collection-cards', async (base, page) => {
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.route('**/api/library', (route) =>
                route.fulfill({ json: library }),
            );
            await page.route('**/api/wishlist', (route) =>
                route.fulfill({ json: wishlist }),
            );
            const tooltip = page.locator('[data-slot="tooltip"]');

            await t.test('each Edition line names its Formats', async () => {
                const owned = await openList(page, base, 'library');
                assert.deepEqual(await lines(editions(owned.nth(0))), [
                    'Standard edition · CD, Vinyl/LP',
                ]);
                assert.deepEqual(await lines(editions(owned.nth(1))), [
                    'Standard edition · Unknown format',
                    'Deluxe · Digital, Unknown format',
                ]);
                const wished = await openList(page, base, 'wishlist');
                assert.deepEqual(await lines(editions(wished.nth(0))), [
                    'Standard edition · CD, Vinyl/LP',
                ]);
                assert.deepEqual(await lines(editions(wished.nth(1))), [
                    'Standard edition · Any format',
                ]);
            });

            for (const width of [1280, 390])
                await t.test(
                    `no Edition line ends in its dot at ${width}`,
                    async () => {
                        await page.setViewportSize({ width, height: 900 });
                        // One letter more on each card, so that some lines
                        // have room for the dot but not for the Format.
                        const json = Array.from({ length: 24 }, (_, index) => ({
                            ...album(index + 1, `Album ${index}`),
                            editionId: id(200 + index),
                            editionName: `Mono ${'n'.repeat(index + 1)}`,
                            formats: [],
                            hasUnknownFormat: true,
                        }));
                        const handler = (route: Route) =>
                            route.fulfill({ json });
                        await page.route('**/api/library', handler);
                        const cards = await openList(page, base, 'library');
                        const found = await dots(
                            editions(cards).locator('> div'),
                        );
                        await page.unroute('**/api/library', handler);
                        assert.equal(found.length, json.length);
                        assert.ok(found.some(({ wraps }) => wraps));
                        assert.deepEqual(
                            found.filter(({ together }) => !together),
                            [],
                        );
                    },
                );

            await t.test('no Artist line ends in its dot', async () => {
                const artist = {
                    id: linked.id,
                    name: linked.name,
                    disambiguation: null,
                    type: null,
                    country: null,
                };
                // One letter more on each card, so that some lines have room
                // for the dot but not for the year.
                const albums = Array.from({ length: 40 }, (_, index) => {
                    const name = `The ${'n'.repeat(index + 1)}`;
                    return {
                        ...album(index + 1, `Album ${index}`),
                        artist: name,
                        credits: [{ ...unlinked, name }],
                    };
                });
                const eligibleIds = albums.map((item) => item.id);
                const saved = albums.map((item) => ({
                    ...item,
                    formats: ['cd'],
                    hasUnknownFormat: false,
                }));
                const heroAlbum = {
                    ...albums[0]!,
                    artist: 'The Known Band',
                    credits: [{ ...unlinked, name: 'The Known Band' }],
                };
                const answers: [string, unknown][] = [
                    ['**/api/library', saved],
                    ['**/api/wishlist', saved],
                    [
                        '**/api/artists/search?*',
                        { artists: [], nextOffset: null, cacheState: 'fresh' },
                    ],
                    [
                        '**/api/albums/search?*',
                        { albums, nextOffset: null, cacheState: 'fresh' },
                    ],
                    [`**/api/artists/${artist.id}`, artist],
                    [
                        `**/api/artists/${artist.id}/albums?*`,
                        {
                            albums,
                            ineligibleIds: [],
                            eligibleIds,
                            nextOffset: null,
                            total: albums.length,
                        },
                    ],
                    [
                        `**/api/artists/${artist.id}/eligibility`,
                        { ineligibleIds: [], eligibleIds },
                    ],
                    [`**/api/albums/${heroAlbum.id}`, { album: heroAlbum }],
                    [
                        `**/api/albums/${heroAlbum.id}/editions`,
                        { album: heroAlbum, editions: [] },
                    ],
                ];
                const handlers = answers.map(
                    ([url, json]) =>
                        [
                            url,
                            (route: Route) => route.fulfill({ json }),
                        ] as const,
                );
                for (const [url, handler] of handlers)
                    await page.route(url, handler);

                const artistLines = page.locator('[data-slot="card-artist"]');
                /** Per place, its lines that wrap and those that end in the dot. */
                const places: { where: string; wraps: boolean; bad: number }[] =
                    [];
                const collect = (
                    found: Awaited<ReturnType<typeof dots>>,
                    where: string,
                ) =>
                    places.push({
                        where,
                        wraps: found.some(({ wraps }) => wraps),
                        bad: found.filter(({ together }) => !together).length,
                    });
                for (const width of [1280, 390]) {
                    await page.setViewportSize({ width, height: 900 });
                    for (const path of [
                        '/',
                        '/wishlist',
                        '/search?q=test',
                        `/artists/${artist.id}`,
                    ]) {
                        await page.goto(`${base}${path}`);
                        await artistLines.nth(albums.length - 1).waitFor();
                        collect(await dots(artistLines), `${path} at ${width}`);
                    }
                }

                // The Album page has one such line, so the width changes.
                await page.goto(`${base}/albums/${heroAlbum.id}`);
                const heroLine = page.locator('[data-slot="album-artist"]');
                await heroLine.waitFor();
                const found = [];
                for (let width = 60; width <= 180; width += 4) {
                    await heroLine.evaluate((element, size) => {
                        element.style.width = `${size}px`;
                    }, width);
                    found.push(...(await dots(heroLine)));
                }
                collect(found, 'the Album page');
                for (const [url, handler] of handlers)
                    await page.unroute(url, handler);
                assert.deepEqual(
                    places.filter(({ wraps, bad }) => !wraps || bad > 0),
                    [],
                );
            });

            await t.test('only the Library has an Unknown chip', async () => {
                const chips = page
                    .getByRole('tablist', { name: 'Format' })
                    .getByRole('tab');
                const formats = [
                    'All',
                    'Vinyl/LP',
                    'CD',
                    'Digital',
                    'Cassette',
                ];
                await openList(page, base, 'library');
                assert.deepEqual(await chips.allInnerTexts(), [
                    ...formats,
                    'Unknown',
                ]);
                await openList(page, base, 'wishlist');
                assert.deepEqual(await chips.allInnerTexts(), formats);
            });

            for (const width of [1280, 390])
                await t.test(
                    `cards in a row are even at ${width}`,
                    async () => {
                        await page.setViewportSize({ width, height: 900 });
                        const cards = await openList(page, base, 'wishlist');
                        const [long, short] = [cards.nth(0), cards.nth(1)];
                        const parts = (card: Locator) =>
                            [
                                card.locator('> div'),
                                card.locator('strong'),
                                card.locator('[data-slot="card-artist"]'),
                                editions(card),
                            ] as const;
                        const [
                            longCard,
                            longName,
                            longArtist,
                            longEditions,
                            shortCard,
                            shortName,
                            shortArtist,
                            shortEditions,
                        ] = await readBoxes(...parts(long), ...parts(short));
                        assert.ok(longCard && longName && longArtist);
                        assert.ok(longEditions && shortCard && shortName);
                        assert.ok(shortArtist && shortEditions);
                        const near = (left: number, right: number) =>
                            assert.ok(
                                Math.abs(left - right) < 1,
                                `${left} and ${right}`,
                            );
                        const bottom = (box: { y: number; height: number }) =>
                            box.y + box.height;
                        near(longCard.y, shortCard.y);
                        near(longCard.height, shortCard.height);
                        // Two lines of the long title for one of the short one.
                        near(longName.height, shortName.height * 2);
                        // The Artist follows its title; the Editions end together.
                        near(
                            longArtist.y - bottom(longName),
                            shortArtist.y - bottom(shortName),
                        );
                        near(bottom(longEditions), bottom(shortEditions));
                    },
                );

            await t.test('a cut title has a tooltip', async () => {
                await page.setViewportSize({ width: 1280, height: 900 });
                const cards = await openList(page, base, 'library');
                await page.keyboard.press('Tab');
                const title = (name: string) =>
                    cards.getByRole('link', { name: new RegExp(`^${name}`) });
                await title(longTitle).focus();
                await tooltip.getByText(longTitle).waitFor();
                const [popup] = await readBoxes(tooltip);
                assert.ok(popup && popup.width <= 320 && popup.x >= 0);
                // The short title is whole, so it opens none.
                await title('B Short').focus();
                await tooltip.waitFor({ state: 'detached' });
                await nextFrames(page);
                assert.equal(await tooltip.count(), 0);
                await cards.nth(0).locator('strong').hover();
                await tooltip.getByText(longTitle).waitFor();
            });

            await t.test(
                'Artist names underline on hover or focus',
                async () => {
                    await assertArtistNames(
                        page,
                        (await openList(page, base, 'library')).nth(0),
                    );
                    await page.route('**/api/albums/search?*', (route) =>
                        route.fulfill({
                            json: { albums: [library[0]], nextOffset: null },
                        }),
                    );
                    await page.goto(`${base}/search?q=known`);
                    const result = page
                        .getByRole('list', { name: 'Album results' })
                        .getByRole('listitem');
                    await result.waitFor();
                    await assertArtistNames(page, result);
                },
            );

            for (const width of [1280, 390])
                await t.test(
                    `the Search form is as wide as its results at ${width}`,
                    async () => {
                        await page.setViewportSize({ width, height: 900 });
                        await page.goto(`${base}/search?q=known`);
                        const results = page.getByRole('list', {
                            name: 'Album results',
                        });
                        await results.waitFor();
                        const input = page.getByLabel('Artist or album');
                        const [form, list, field, button] = await readBoxes(
                            page.locator('form').filter({ has: input }),
                            results,
                            input,
                            page.getByRole('button', {
                                name: 'Search',
                                exact: true,
                            }),
                        );
                        assert.ok(form && list && field && button);
                        assert.ok(Math.abs(form.x - list.x) < 0.5);
                        assert.ok(Math.abs(form.width - list.width) < 0.5);
                        if (width === 390) {
                            assert.ok(button.y >= field.y + field.height);
                            return;
                        }
                        assert.ok(button.x >= field.x + field.width);
                        assert.ok(Math.abs(button.y - field.y) < 0.5);
                        assert.ok(Math.abs(button.height - field.height) < 0.5);
                    },
                );
        }),
);
