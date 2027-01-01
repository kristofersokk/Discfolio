import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page, Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { fitsWindow } from './support/fits-window.ts';
import { heldRequests } from './support/held-requests.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';

const id = (number: number) =>
    `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const artistId = id(950);
const artist = {
    id: artistId,
    name: 'Card artist',
    disambiguation: 'a disambiguation',
    type: 'Group',
    country: 'GB',
};
const albums = Array.from({ length: 12 }, (_, index) => ({
    id: id(960 + index),
    title: `Album ${index + 1}`,
    artist: artist.name,
    year: '2001',
    credits: [{ id: artistId, name: artist.name, joinPhrase: '' }],
}));
const artistUrl = `**/api/artists/${artistId}`;

/** Mocks an Artist, whose requests succeed. */
async function routeArtist(page: Page) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    await page.route(`${artistUrl}*`, (route) =>
        route.fulfill({ json: artist }),
    );
    await page.route(`${artistUrl}/image`, (route) =>
        route.fulfill({ status: 404 }),
    );
    await page.route(`${artistUrl}/eligibility`, (route) =>
        route.fulfill({ json: { ineligibleIds: [], eligibleIds: [] } }),
    );
    await page.route(`${artistUrl}/albums?*`, (route) =>
        route.fulfill({
            json: {
                albums,
                ineligibleIds: [],
                nextOffset: null,
                total: albums.length,
            },
        }),
    );
}

test(
    'a request that fails says so in a sentence on the Artist page',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('artist-page-errors', async (base, page) => {
            page.setDefaultTimeout(10_000);
            const eligibility =
                'Saved album eligibility could not be loaded. Please retry.';
            const catalog = 'The catalog request failed. Please retry.';
            const unanswered = heldRequests();
            const abort = (route: Route) => route.abort();
            for (const { name, url, fail, message, retry } of [
                {
                    name: 'eligibility without an answer in time',
                    url: `${artistUrl}/eligibility`,
                    fail: () => unanswered.hold(),
                    message: eligibility,
                    retry: 'Retry eligibility',
                },
                {
                    name: 'eligibility that cannot be reached',
                    url: `${artistUrl}/eligibility`,
                    fail: abort,
                    message: eligibility,
                    retry: 'Retry eligibility',
                },
                {
                    name: 'eligibility in an unexpected form',
                    url: `${artistUrl}/eligibility`,
                    fail: (route: Route) =>
                        route.fulfill({ json: { ineligibleIds: 'none' } }),
                    message: eligibility,
                    retry: 'Retry eligibility',
                },
                {
                    name: 'the Library',
                    url: '**/api/library',
                    fail: abort,
                    message: 'Library request failed. Please retry.',
                    retry: 'Retry saved albums',
                },
                {
                    name: 'the Artist',
                    url: `${artistUrl}*`,
                    fail: abort,
                    message: catalog,
                    retry: 'Retry',
                },
                {
                    name: 'a discography page',
                    url: `${artistUrl}/albums?*`,
                    fail: abort,
                    message: catalog,
                    retry: 'Retry',
                },
            ])
                await t.test(name, async () => {
                    await routeArtist(page);
                    let failing = true;
                    await page.route(url, (route) =>
                        failing ? fail(route) : route.fallback(),
                    );
                    await page.goto(`${base}/artists/${artistId}`);
                    const alert = page.locator('section').getByRole('alert');
                    const button = alert.getByRole('button', {
                        name: retry,
                        exact: true,
                    });
                    await button.waitFor();
                    assert.deepEqual(
                        await alert.getByRole('paragraph').allTextContents(),
                        [message],
                    );
                    failing = false;
                    await button.click();
                    await page.getByText('Discography complete.').waitFor();
                    await alert.waitFor({ state: 'detached' });
                });
            unanswered.releaseAll();
        }),
);

const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
);
const image = {
    contentType: 'image/png',
    headers: {
        'X-Artist-Image-Credit': encodeURIComponent(
            JSON.stringify({
                credit: 'A photographer',
                license: 'CC BY-SA 4.0',
                licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
                sourceUrl:
                    'https://commons.wikimedia.org/wiki/File:Portrait.png',
            }),
        ),
    },
    body: pixel,
};
const savedAlbum = { ...albums[0]!, formats: [] };

/** The parts of the page. */
const parts = (page: Page) => ({
    artistCard: page.getByRole('region', { name: 'Artist details' }),
    discographyCard: page.getByRole('region', { name: 'Discography' }),
    heading: page.getByRole('heading', { level: 1 }),
    menu: page.getByRole('button', { name: `Artist actions for` }),
    skeletonCards: page.locator('[data-slot="browse-card-skeletons"] li'),
    status: page.locator('p.search-status'),
});
const boxes = async (first: Locator, ...others: Locator[]) =>
    (await readBoxes(first, ...others)).map((box) => {
        assert.ok(box);
        return {
            ...box,
            right: box.x + box.width,
            bottom: box.y + box.height,
        };
    });
/** How many of the cards stand in the first row. */
const columns = (cards: Locator) =>
    cards.evaluateAll((elements) => {
        const tops = elements.map(
            (element) => element.getBoundingClientRect().top,
        );
        return tops.filter((top) => top === tops[0]).length;
    });
const near = (actual: number, expected: number, what: string) =>
    assert.ok(
        Math.abs(actual - expected) <= 1,
        `${what}: ${actual} instead of ${expected}`,
    );

test(
    'the Artist and the discography each have a card that fits every width',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('artist-page-cards', async (base, page) => {
            page.setDefaultTimeout(10_000);
            const {
                artistCard,
                discographyCard,
                heading,
                menu,
                skeletonCards,
                status,
            } = parts(page);
            const cards = discographyCard
                .getByRole('list', { name: 'Discography' })
                .getByRole('listitem');
            const portrait = artistCard.getByAltText(artist.name);
            const open = async () => {
                await page.goto(`${base}/artists/${artistId}`);
                await page.getByText('Discography complete.').waitFor();
            };
            const routeImage = () =>
                page.route(`${artistUrl}/image`, (route) =>
                    route.fulfill(image),
                );

            await t.test('layout', async () => {
                await routeArtist(page);
                await routeImage();
                for (const [width, columnCount, stacked] of [
                    [1280, 3, false],
                    [768, 1, true],
                    [390, 1, true],
                ] as const) {
                    await page.setViewportSize({ width, height: 900 });
                    await open();
                    await portrait.waitFor();
                    const [
                        top,
                        below,
                        picture,
                        credit,
                        name,
                        actions,
                        details,
                    ] = await boxes(
                        artistCard,
                        discographyCard,
                        portrait,
                        artistCard.locator('figcaption'),
                        heading,
                        menu,
                        artistCard.getByText('a disambiguation · Group · GB'),
                    );
                    assert.ok(top && below && picture && credit);
                    assert.ok(name && actions && details);
                    near(below.y - top.bottom, 24, 'space between the cards');
                    near(picture.width, stacked ? 224 : 240, 'image width');
                    near(picture.height, picture.width, 'square image');
                    assert.ok(credit.y >= picture.bottom);
                    if (stacked) assert.ok(name.y >= credit.bottom);
                    else {
                        assert.ok(name.x >= picture.right);
                        near(name.y, picture.y, 'name level with the image');
                    }
                    near(actions.y, name.y, 'menu level with the name');
                    assert.ok(actions.x >= name.right);
                    assert.ok(details.y >= name.bottom);
                    assert.equal(await columns(cards), columnCount);
                    assert.equal(await fitsWindow(page), true);
                }
            });

            await t.test('an Album shows its outline when used', async () => {
                const border = () =>
                    cards
                        .first()
                        .locator('.album-card')
                        .evaluate(
                            (card) => getComputedStyle(card).borderTopColor,
                        );
                assert.equal(await border(), 'rgba(0, 0, 0, 0)');
                await cards.first().getByRole('link').first().focus();
                const outline = await page.locator('body').evaluate((body) => {
                    body.style.outlineColor = 'var(--color-tertiary)';
                    return getComputedStyle(body).outlineColor;
                });
                assert.equal(
                    await readUntil(border, (color) => color === outline),
                    outline,
                );
            });

            await t.test('the card follows its own width', async () => {
                await page.setViewportSize({ width: 1280, height: 900 });
                await open();
                await portrait.waitFor();
                await page
                    .getByRole('main')
                    .evaluate((main) => (main.style.maxWidth = '36rem'));
                const [picture, name] = await boxes(portrait, heading);
                assert.ok(picture && name && name.y >= picture.bottom);
            });

            await t.test('enlarged text and long texts', async () => {
                await page.route(`${artistUrl}*`, (route) =>
                    route.fulfill({
                        json: {
                            ...artist,
                            name: 'The Presidents of the United States of America',
                            disambiguation: `a${'verylongword'.repeat(8)}`,
                        },
                    }),
                );
                for (const [width, size] of [
                    [1280, 32],
                    [390, 16],
                    [390, 32],
                ] as const) {
                    await page.setViewportSize({ width, height: 900 });
                    await open();
                    await page.evaluate(
                        (text) =>
                            (document.documentElement.style.fontSize = `${text}px`),
                        size,
                    );
                    assert.equal(
                        await fitsWindow(page),
                        true,
                        `${width} wide with ${size}px text`,
                    );
                    const [card, name, actions] = await boxes(
                        artistCard,
                        heading,
                        menu,
                    );
                    assert.ok(card && name && actions);
                    assert.ok(actions.x >= name.right);
                    assert.ok(actions.right <= card.right);
                    const [filter, sort] = await boxes(
                        page.getByLabel('Filter discography'),
                        page.getByLabel('Sort by'),
                    );
                    assert.ok(filter && sort && sort.y >= filter.bottom);
                }
            });

            await page.setViewportSize({ width: 1280, height: 900 });
            await t.test('loading', async () => {
                await routeArtist(page);
                await routeImage();
                const held = heldRequests();
                await page.route(`${artistUrl}*`, async (route) => {
                    await held.hold();
                    await route.fallback();
                });
                await page.goto(`${base}/artists/${artistId}`);
                await held.held();
                await skeletonCards.first().waitFor();
                assert.equal(await heading.count(), 0);
                assert.equal(
                    await artistCard.getAttribute('aria-busy'),
                    'true',
                );
                // The image, the name, the details and 4 lines of description.
                const skeletons = artistCard.locator('[data-slot="skeleton"]');
                assert.equal(await skeletons.count(), 7);
                assert.equal(await skeletonCards.count(), 6);
                assert.equal(await columns(skeletonCards), 3);
                const [artwork, line] = await boxes(
                    skeletonCards
                        .first()
                        .locator('[data-slot="skeleton"]')
                        .first(),
                    status,
                );
                near(artwork!.width, 80, 'artwork Skeleton width');
                near(artwork!.height, 80, 'artwork Skeleton height');
                assert.match(
                    (await status.textContent()) ?? '',
                    /Loading catalog/u,
                );
                assert.equal(line!.height, 0, 'only announced');
                assert.equal(
                    await status.locator('[data-slot="skeleton"]').count(),
                    0,
                );
                const [before] = await boxes(skeletons.first());
                held.releaseAll();
                await portrait.waitFor();
                const [after] = await boxes(portrait);
                assert.deepEqual(
                    [after!.x, after!.y, after!.width, after!.height],
                    [before!.x, before!.y, before!.width, before!.height],
                    'the image takes the place of its Skeleton',
                );
                assert.equal(
                    await artistCard.locator('[data-slot="skeleton"]').count(),
                    0,
                );
            });

            for (const width of [1280, 768, 390])
                await t.test(
                    `the Albums appear where their Skeletons stood, at ${width}`,
                    async () => {
                        await page.setViewportSize({ width, height: 900 });
                        await routeArtist(page);
                        const held = heldRequests();
                        await page.route(
                            `${artistUrl}/albums?*`,
                            async (route) => {
                                await held.hold();
                                await route.fallback();
                            },
                        );
                        await page.goto(`${base}/artists/${artistId}`);
                        await held.held();
                        const firstCard = discographyCard.locator(
                            '.browse-results .album-card',
                        );
                        const place = async () => {
                            const [sort, album] = await boxes(
                                page.getByLabel('Sort by'),
                                firstCard.first(),
                            );
                            return {
                                x: album!.x,
                                y: album!.y,
                                below: album!.y - sort!.bottom,
                            };
                        };
                        await heading.waitFor();
                        await skeletonCards.first().waitFor();
                        const before = await place();
                        held.releaseAll();
                        await page.getByText('Discography complete.').waitFor();
                        await skeletonCards
                            .first()
                            .waitFor({ state: 'detached' });
                        const after = await readUntil(
                            place,
                            (found) => found.y === before.y,
                            2000,
                        );
                        assert.deepEqual(after, before);
                        near(before.below, 16, 'space below the sort');
                    },
                );
            await page.setViewportSize({ width: 1280, height: 900 });

            await t.test('an Artist without an image', async () => {
                await routeArtist(page);
                await open();
                const placeholder = artistCard.getByRole('img', {
                    name: 'Artist image missing',
                });
                const [missing, name] = await boxes(placeholder, heading);
                near(missing!.width, 240, 'placeholder width');
                near(missing!.height, 240, 'placeholder height');
                assert.ok(name!.x >= missing!.right);
                assert.deepEqual(
                    await placeholder.evaluate((element) => [
                        getComputedStyle(element).backgroundColor,
                    ]),
                    await page
                        .locator('body')
                        .evaluate((element) => [
                            getComputedStyle(element).backgroundColor,
                        ]),
                );
            });

            await t.test(
                'a refresh looks again for a missing image',
                async () => {
                    await routeArtist(page);
                    await open();
                    const placeholder = artistCard.getByRole('img', {
                        name: 'Artist image missing',
                    });
                    await placeholder.waitFor();
                    const held = heldRequests();
                    await page.route(`${artistUrl}/image`, async (route) => {
                        await held.hold();
                        await route.fulfill(image);
                    });
                    await menu.click();
                    await page
                        .getByRole('menuitem', { name: 'Refresh discography' })
                        .click();
                    await held.held();
                    // The placeholder stays until there is an image.
                    assert.equal(await placeholder.count(), 1);
                    held.releaseAll();
                    await portrait.waitFor();
                    assert.equal(await placeholder.count(), 0);
                    await routeArtist(page);
                },
            );

            for (const [result, answer] of [
                ['finds', image],
                ['misses', { status: 404 }],
            ] as const)
                await t.test(
                    `an update that ${result} a failed image keeps the focus of its Retry`,
                    async () => {
                        await routeArtist(page);
                        const held = heldRequests();
                        await page.route(`${artistUrl}*`, async (route) => {
                            const again = route
                                .request()
                                .url()
                                .endsWith('refresh=1');
                            if (again) await held.hold();
                            await route.fulfill({
                                json: {
                                    ...artist,
                                    ...(again
                                        ? { load: 'one' }
                                        : {
                                              discography: {
                                                  albums,
                                                  ineligibleIds: [],
                                                  pseudoOnlyIds: [],
                                                  lostAlbums: false,
                                                  freshFor: 0,
                                              },
                                          }),
                                },
                            });
                        });
                        let found = false;
                        await page.route(`${artistUrl}/image`, (route) =>
                            route.fulfill(found ? answer : { status: 503 }),
                        );
                        const focused = () =>
                            page.evaluate(
                                () =>
                                    document.activeElement?.getAttribute(
                                        'aria-label',
                                    ) ?? document.activeElement?.textContent,
                            );
                        await open();
                        const retry = artistCard.getByRole('button', {
                            name: 'Retry Artist image',
                        });
                        for (const pressed of [true, false]) {
                            found = false;
                            if (!pressed) await open();
                            await retry.waitFor();
                            await held.held();
                            found = true;
                            const filter =
                                discographyCard.getByLabel(
                                    'Filter discography',
                                );
                            await (pressed ? retry : filter).focus();
                            held.releaseNext();
                            await retry.waitFor({ state: 'detached' });
                            await artistCard
                                .getByRole('img', {
                                    name:
                                        answer === image
                                            ? artist.name
                                            : 'Artist image missing',
                                })
                                .waitFor();
                            if (pressed)
                                assert.equal(
                                    await focused(),
                                    `${artist.name} Artist image`,
                                );
                            // Focus that is elsewhere is not taken.
                            else
                                assert.ok(
                                    await filter.evaluate(
                                        (element) =>
                                            element === document.activeElement,
                                    ),
                                );
                        }
                    },
                );

            await t.test('an Artist without details', async () => {
                await page.route(`${artistUrl}*`, (route) =>
                    route.fulfill({
                        json: {
                            ...artist,
                            disambiguation: null,
                            type: null,
                            country: null,
                        },
                    }),
                );
                await open();
                await artistCard
                    .getByRole('img', { name: 'Artist image missing' })
                    .waitFor();
                assert.equal(
                    await artistCard.getByRole('paragraph').count(),
                    0,
                );
            });

            await t.test('an Artist that could not be loaded', async () => {
                await routeArtist(page);
                await page.route(`${artistUrl}*`, (route) =>
                    route.fulfill({ status: 503, json: { error: 'Busy.' } }),
                );
                await page.goto(`${base}/artists/${artistId}`);
                await discographyCard
                    .getByRole('button', { name: 'Retry', exact: true })
                    .waitFor();
                assert.equal(await artistCard.count(), 0);
                assert.equal(
                    await status.textContent(),
                    'Discography incomplete. The last request failed.',
                );
            });

            await t.test('one known only from saved Albums', async () => {
                await page.route('**/api/library', (route) =>
                    route.fulfill({ json: [savedAlbum] }),
                );
                await page.goto(`${base}/artists/${artistId}`);
                await discographyCard
                    .getByRole('button', { name: 'Retry', exact: true })
                    .waitFor();
                await heading.waitFor();
                assert.equal(await heading.textContent(), artist.name);
                await menu.waitFor();
                await artistCard
                    .getByRole('img', { name: 'Artist image missing' })
                    .waitFor();
                assert.equal(
                    await artistCard.getByRole('paragraph').count(),
                    0,
                );
                assert.equal(
                    await artistCard.locator('[data-slot="skeleton"]').count(),
                    0,
                );
                assert.equal(await cards.count(), 1);
            });
        }),
);

test(
    'the Skeletons of Search results have artwork of the real size',
    { timeout: 180_000 },
    () =>
        withDemoApp('search-skeletons', async (base, page) => {
            const held = heldRequests();
            await page.route('**/api/albums/search?*', async (route) => {
                await held.hold();
                await route.fulfill({ json: { albums, nextOffset: null } });
            });
            await page.route('**/artwork*', (route) =>
                route.fulfill({ status: 404 }),
            );
            await page.goto(`${base}/search?q=card`);
            await held.held();
            const size = (element: Locator) =>
                readUntil(
                    async () => {
                        const [box] = await boxes(element.first());
                        return [box!.width, box!.height];
                    },
                    ([width]) => width === 80,
                    2000,
                );
            // An Artist's Skeleton has no artwork.
            const artworkSkeleton = page
                .locator('.browse-card-skeleton > [data-slot="skeleton"]')
                .first();
            await artworkSkeleton.waitFor();
            assert.deepEqual(await size(artworkSkeleton), [80, 80]);
            held.releaseAll();
            const artwork = page
                .getByRole('list', { name: 'Album results' })
                .locator('[data-slot="album-artwork"]');
            await artwork.first().waitFor();
            assert.deepEqual(await size(artwork), [80, 80]);
        }),
);
