import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { readBoxes } from './support/read-boxes.ts';
import { transitionDone } from './support/transition-done.ts';

const artist = {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Test Artist',
    disambiguation: null,
    type: 'Person',
    country: 'GB',
};
const album = {
    id: '00000000-0000-4000-8000-000000000002',
    title: 'Test Album',
    artist: artist.name,
    year: '2001',
    credits: [{ id: artist.id, name: artist.name, joinPhrase: '' }],
};

/** Answers the app's API with one Album, in the Library, and its Artist. */
async function useOneAlbum(page: Page) {
    const saved = {
        ...album,
        formats: ['cd'],
        hasUnknownFormat: false,
    };
    const answers: [string | RegExp, unknown][] = [
        ['**/api/library', [saved]],
        ['**/api/wishlist', []],
        [
            '**/api/artists/search?*',
            { artists: [artist], nextOffset: null, cacheState: 'fresh' },
        ],
        [
            '**/api/albums/search?*',
            { albums: [album], nextOffset: null, cacheState: 'fresh' },
        ],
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
        [`**/api/albums/${album.id}`, { album }],
        [`**/api/albums/${album.id}/editions`, { album, editions: [] }],
    ];
    for (const [url, json] of answers)
        await page.route(url, (route) => route.fulfill({ json }));
}

const main = (page: Page) => page.locator('main');
const back = (page: Page) =>
    main(page).getByRole('link', { name: 'Back', exact: true });

/** Clicks a link and waits for the page with this level 1 heading. */
async function follow(
    page: Page,
    link: ReturnType<Page['getByRole']>,
    heading: string,
) {
    await transitionDone(page);
    await link.click();
    await main(page)
        .getByRole('heading', { level: 1, name: heading, exact: true })
        .waitFor();
}
const goBack = (page: Page, heading: string) =>
    follow(page, back(page), heading);
const openArtist = (page: Page) =>
    follow(
        page,
        main(page).getByRole('link', { name: artist.name, exact: true }),
        artist.name,
    );
const openAlbum = (page: Page) =>
    follow(
        page,
        main(page).getByRole('link', { name: new RegExp(`^${album.title}`) }),
        album.title,
    );
const pathOf = (page: Page) => {
    const { pathname, search } = new URL(page.url());
    return `${pathname}${search}`;
};

test(
    'the back link of a detail page opens the previous page',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('back-link', async (base, page) => {
            await useOneAlbum(page);

            await t.test('from an Artist and an Album to Search', async () => {
                await page.goto(`${base}/search?q=test`);
                await follow(
                    page,
                    page
                        .getByRole('list', { name: 'Artist results' })
                        .getByRole('link'),
                    artist.name,
                );
                await goBack(page, 'Search music');
                assert.equal(pathOf(page), '/search?q=test');
                await openAlbum(page);
                await goBack(page, 'Search music');
                assert.equal(pathOf(page), '/search?q=test');
            });

            await t.test('from an Artist to a filtered Library', async () => {
                await page.goto(`${base}/?format=cd`);
                await openArtist(page);
                await goBack(page, 'Library');
                assert.equal(pathOf(page), '/?format=cd');
            });

            await t.test(
                'from an Album to its Artist, and on to the Library',
                async () => {
                    await page.goto(`${base}/?format=cd`);
                    await openArtist(page);
                    const artistPath = pathOf(page);
                    await openAlbum(page);
                    // A reload keeps the way back.
                    await page.reload();
                    await goBack(page, artist.name);
                    assert.equal(pathOf(page), artistPath);
                    await goBack(page, 'Library');
                    assert.equal(pathOf(page), '/?format=cd');
                },
            );

            await t.test(
                'an Album and an Artist that link to each other do not loop',
                async () => {
                    await page.goto(`${base}/search?q=test`);
                    await openAlbum(page);
                    await openArtist(page);
                    await openAlbum(page);
                    await goBack(page, artist.name);
                    await goBack(page, album.title);
                    await goBack(page, 'Search music');
                    assert.equal(pathOf(page), '/search?q=test');
                },
            );

            await t.test('without a previous page to the Library', async () => {
                for (const path of [
                    `/artists/${artist.id}`,
                    `/albums/${album.id}`,
                    '/artists/invalid',
                    '/albums/invalid',
                    `/artists/${artist.id}?returnTo=https%3A%2F%2Fexample.invalid`,
                    `/albums/${album.id}?returnTo=%2F%2Fexample.invalid`,
                ]) {
                    await page.goto(`${base}${path}`);
                    await goBack(page, 'Library');
                    assert.equal(pathOf(page), '/', path);
                }
            });

            await t.test('it is the same on both pages', async () => {
                for (const width of [390, 1280]) {
                    await page.setViewportSize({ width, height: 844 });
                    const links = [];
                    for (const path of [
                        `/artists/${artist.id}`,
                        `/albums/${album.id}`,
                    ]) {
                        await page.goto(`${base}${path}`);
                        await back(page).waitFor();
                        const [box] = await readBoxes(back(page));
                        links.push({
                            box,
                            html: await back(page).evaluate(
                                (element) => element.outerHTML,
                            ),
                        });
                    }
                    assert.deepEqual(links[0], links[1]);
                    assert.equal(links[0]?.box?.height, 44);
                }
            });
        }),
);
