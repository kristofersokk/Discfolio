import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { Locator, Page, Route } from 'playwright';
import {
    albumWishAlbum,
    everyLevelWishes,
    previewAlbums,
    previewWishlistAlbums,
} from '@/demo-mode/fixtures';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';
import { readBoxes } from './support/read-boxes.ts';

const artist = {
    id: '00000000-0000-4000-8000-000000000a01',
    name: 'Badge artist',
    disambiguation: null,
    type: 'Group',
    country: null,
};
const album = (id: string, title: string) => ({
    id,
    title,
    artist: artist.name,
    year: '2001',
    credits: [{ id: artist.id, name: artist.name, joinPhrase: '' }],
});
const owned = album(previewAlbums[0]!.id, 'Owned');
const unsaved = album('00000000-0000-4000-8000-000000000a02', 'Unsaved');
/** Albums that are saved in the demo database, by what saves them. */
const catalog = [
    owned,
    album(albumWishAlbum.id, 'Wished in any edition'),
    album(previewWishlistAlbums[1]!.id, 'Wished in an Edition'),
    album(everyLevelWishes.albumId, 'Wished as a Release'),
    album(previewAlbums[1]!.id, 'Owned and wished'),
    unsaved,
];

const json = (body: unknown) => (route: Route) => route.fulfill({ json: body });

/** Mocks a search and an Artist page that list the same Albums. */
async function routeCatalog(page: Page, albums = catalog) {
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    await page.route(
        '**/api/artists/search?*',
        json({ artists: [artist], nextOffset: null }),
    );
    await page.route(
        '**/api/albums/search?*',
        json({ albums, nextOffset: null }),
    );
    const url = `**/api/artists/${artist.id}`;
    await page.route(`${url}*`, json(artist));
    await page.route(`${url}/image`, (route) => route.fulfill({ status: 404 }));
    await page.route(
        `${url}/eligibility`,
        json({ ineligibleIds: [], eligibleIds: [] }),
    );
    await page.route(
        `${url}/albums?*`,
        json({
            albums,
            ineligibleIds: [],
            nextOffset: null,
            total: albums.length,
        }),
    );
}

const pages = [
    { name: 'Search', path: '/search?q=badge', list: 'Album results' },
    {
        name: 'the Artist page',
        path: `/artists/${artist.id}`,
        list: 'Discography',
    },
];
const card = (list: Locator, title: string) =>
    list.getByRole('listitem').filter({
        has: list
            .page()
            .locator('strong', { hasText: new RegExp(`^${title}$`, 'u') }),
    });
const badges = (area: Locator) => area.locator('[data-slot="saved-badge"]');
/** What a card shows besides its cover while something in it loads. */
const skeletons = (area: Locator) =>
    area.locator(':not([data-slot="album-artwork"]) > [data-slot="skeleton"]');

test(
    'Search and the Artist page show in the same badges which Albums are saved',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('saved-badges', async (base, page, database) => {
            // Ten is wished for at every level: this leaves its exact Releases.
            const storage = new DatabaseSync(database, { timeout: 5000 });
            storage
                .prepare(
                    'delete from wishlist_selections where album_id = ? and release_id is null',
                )
                .run(everyLevelWishes.albumId);
            storage.close();
            const wish = await page.request.put(
                `${base}/api/albums/${previewAlbums[1]!.id}/wish`,
                {
                    data: {
                        target: { type: 'album' },
                        formats: [],
                        album: catalog[4],
                    },
                },
            );
            assert.equal(wish.status(), 200, await wish.text());
            await routeCatalog(page);

            for (const { name, path, list } of pages)
                await t.test(name, async () => {
                    await page.goto(`${base}${path}`);
                    const albums = page.getByRole('list', { name: list });
                    await badges(albums).nth(5).waitFor();
                    const shown: Record<string, string[]> = {};
                    for (const { title } of catalog)
                        shown[title] = await badges(
                            card(albums, title),
                        ).allInnerTexts();
                    assert.deepEqual(shown, {
                        Owned: ['In Library'],
                        'Wished in any edition': ['On Wishlist'],
                        'Wished in an Edition': ['On Wishlist'],
                        'Wished as a Release': ['On Wishlist'],
                        'Owned and wished': ['In Library', 'On Wishlist'],
                        Unsaved: [],
                    });
                    const both = card(albums, 'Owned and wished');
                    for (const [index, colour] of [
                        [0, 'secondary'],
                        [1, 'wishlist'],
                    ] as const) {
                        const [look, expected] = await badges(both)
                            .nth(index)
                            .evaluate((badge, colour) => {
                                const probe = document.createElement('i');
                                probe.style.background = `var(--color-${colour})`;
                                probe.style.color = `var(--color-${colour}-foreground)`;
                                badge.parentElement!.append(probe);
                                const colours = [badge, probe].map(
                                    (element) => {
                                        const style = getComputedStyle(element);
                                        return [
                                            style.backgroundColor,
                                            style.color,
                                        ];
                                    },
                                );
                                probe.remove();
                                return colours;
                            }, colour);
                        assert.deepEqual(look, expected, colour);
                    }
                    // A row of their own, below the Artists and year.
                    const [year, first, second] = await readBoxes(
                        both.getByText('2001'),
                        badges(both).nth(0),
                        badges(both).nth(1),
                    );
                    assert.ok(year && first && second);
                    assert.ok(first.y >= year.y + year.height);
                    assert.equal(second.y, first.y);
                });

            await page.goto(`${base}/search?q=badge`);
            const artists = page.getByRole('list', { name: 'Artist results' });
            await artists.getByText(artist.name).waitFor();
            await badges(page.locator('main')).nth(5).waitFor();
            assert.equal(await badges(artists).count(), 0);
        }),
);

test(
    'nothing stands in for the badges until it is known which Albums are saved',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('saved-badges-loading', async (base, page) => {
            await routeCatalog(page, [owned, unsaved]);
            let holding = true;
            const saved = heldRequests();
            await page.route(/\/api\/(library|wishlist)$/u, async (route) => {
                if (holding) await saved.hold();
                await route.continue();
            });
            for (const { name, path, list } of pages)
                await t.test(name, async () => {
                    holding = true;
                    await page.goto(`${base}${path}`);
                    const albums = page.getByRole('list', { name: list });
                    await card(albums, 'Owned').waitFor();
                    await saved.held();
                    assert.equal(await badges(albums).count(), 0);
                    assert.equal(await skeletons(albums).count(), 0);
                    holding = false;
                    saved.releaseAll();
                    await card(albums, 'Owned')
                        .getByText('In Library', { exact: true })
                        .waitFor();
                });

            await t.test(
                'what was known stays while it loads again',
                async () => {
                    // The Artist page, reached from Search without a reload.
                    await page.goto(`${base}/search?q=badge`);
                    const results = page.getByRole('list', {
                        name: 'Album results',
                    });
                    await badges(results).first().waitFor();
                    holding = true;
                    await page
                        .getByRole('list', { name: 'Artist results' })
                        .getByRole('link')
                        .click();
                    const discography = page.getByRole('list', {
                        name: 'Discography',
                    });
                    await card(discography, 'Owned').waitFor();
                    await saved.held();
                    assert.deepEqual(
                        await badges(discography).allInnerTexts(),
                        ['In Library'],
                    );
                    holding = false;
                    saved.releaseAll();
                },
            );
        }),
);

test(
    'Search says when it cannot load which Albums are saved, and retries',
    { timeout: 180_000 },
    () =>
        withDemoApp('saved-badges-failed', async (base, page) => {
            page.setDefaultTimeout(10_000);
            await routeCatalog(page);
            const searches = heldRequests();
            await page.route('**/api/albums/search?*', async (route) => {
                await searches.hold();
                await route.fallback();
            });
            let failing = true;
            let holding = false;
            const saved = heldRequests();
            await page.route('**/api/library', async (route) => {
                if (holding) await saved.hold();
                await (failing ? route.abort() : route.continue());
            });
            await page.goto(`${base}/search?q=badge`);
            const section = page.getByRole('region', { name: 'Albums' });
            const alert = section.getByRole('alert');
            await searches.held();
            // Without results there is nothing that the failure is about.
            await page.waitForFunction(() =>
                performance
                    .getEntriesByType('resource')
                    .some(({ name }) => name.endsWith('/api/wishlist')),
            );
            assert.equal(await alert.count(), 0);
            searches.releaseAll();

            const albums = page.getByRole('list', { name: 'Album results' });
            const retry = alert.getByRole('button', {
                name: 'Retry saved albums',
                exact: true,
            });
            await retry.waitFor();
            assert.deepEqual(
                await alert.getByRole('paragraph').allTextContents(),
                ['Library request failed. Please retry.'],
            );
            const [message, results] = await readBoxes(alert, albums);
            assert.ok(message && results);
            assert.ok(message.y + message.height <= results.y);
            // What did load shows.
            await card(albums, 'Wished in any edition')
                .getByText('On Wishlist', { exact: true })
                .waitFor();
            assert.equal(await albums.getByText('In Library').count(), 0);

            // Both fail: each has its own sentence.
            await page.route('**/api/wishlist', (route) =>
                failing
                    ? route.fulfill({
                          status: 500,
                          json: { error: 'Wishlist unavailable.' },
                      })
                    : route.fallback(),
            );
            await retry.click();
            await alert.getByText('Wishlist unavailable.').waitFor();
            assert.deepEqual(
                await alert.getByRole('paragraph').allTextContents(),
                [
                    'Library request failed. Please retry.',
                    'Wishlist unavailable.',
                ],
            );

            failing = false;
            holding = true;
            await retry.focus();
            await page.keyboard.press('Enter');
            await saved.held();
            await alert.waitFor({ state: 'detached' });
            const line = section.getByRole('status').first();
            assert.equal(
                await line.evaluate(
                    (element) => element === document.activeElement,
                ),
                true,
            );
            await section.getByText('Checking saved album status...').waitFor();
            saved.releaseAll();
            await card(albums, 'Owned')
                .getByText('In Library', { exact: true })
                .waitFor();
            await section.getByText('Saved album status checked.').waitFor();
            assert.equal(await alert.count(), 0);
            // The search itself was not made again.
            assert.match(await line.innerText(), /^6 albums found/u);
        }),
);
