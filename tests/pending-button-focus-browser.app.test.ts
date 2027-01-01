import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page, Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';
import { nextFrames } from './support/next-frames.ts';

type Answer = Parameters<Route['fulfill']>[0];

// A demo Library Album.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const failed = { status: 503, json: { error: 'Offline for now.' } };

/** Waits until the element has the focus. */
async function waitForFocus(page: Page, locator: Locator) {
    await page.waitForFunction(
        (expected) => document.activeElement === expected,
        await locator.elementHandle(),
    );
}

/**
 * Checks a focused button whose request is held: it has the focus, is
 * announced as unavailable, has a Spinner at full strength, and leaves keys
 * such as Page Down to the page.
 */
async function expectPendingWithFocus(page: Page, button: Locator) {
    await button.locator('[data-slot="spinner"]').waitFor();
    // A disabled button loses the focus only once a frame is drawn.
    await nextFrames(page);
    assert.deepEqual(
        await button.evaluate((element) => {
            const { cursor, opacity } = getComputedStyle(element);
            return {
                focused: element === document.activeElement,
                unavailable: element.getAttribute('aria-disabled'),
                cursor,
                opacity,
                pageKeepsKeys: element.dispatchEvent(
                    new KeyboardEvent('keydown', {
                        key: 'PageDown',
                        bubbles: true,
                        cancelable: true,
                    }),
                ),
            };
        }),
        {
            focused: true,
            unavailable: 'true',
            cursor: 'wait',
            opacity: '1',
            pageKeepsKeys: true,
        },
    );
}

/** Presses a focused button in every way there is. */
async function pressAgain(page: Page, button: Locator) {
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await button.click({ force: true });
}

test(
    'Save in the collection dialog keeps the focus while it saves and when it fails',
    { timeout: 180_000 },
    () =>
        withDemoApp('pending-button-focus', async (base, page) => {
            const requests = heldRequests();
            let saves = 0;
            await page.route('**/selections', async (route) => {
                if (route.request().method() !== 'PUT') return route.continue();
                saves += 1;
                await requests.hold();
                return route.fulfill(failed);
            });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            await page.getByRole('button', { name: 'Album actions' }).click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            const dialog = page.getByRole('dialog');
            const save = dialog.getByRole('button', {
                name: 'Save selections',
            });
            const alert = dialog.getByRole('alert');
            await dialog
                .getByRole('switch', { name: 'Deluxe edition', exact: true })
                .check();
            await dialog
                .getByRole('checkbox', { name: 'CD', exact: true })
                .last()
                .check();

            await save.focus();
            await page.keyboard.press('Enter');
            await requests.held();
            await expectPendingWithFocus(page, save);
            await pressAgain(page, save);
            requests.releaseNext();
            await alert.filter({ hasText: 'Offline for now.' }).waitFor();
            await waitForFocus(page, save);
            assert.equal(saves, 1);

            // A collector who has moved on keeps their place.
            const picker = dialog.locator('summary').first();
            await page.keyboard.press('Enter');
            await requests.held();
            await picker.focus();
            requests.releaseNext();
            await alert.filter({ hasText: 'Offline for now.' }).waitFor();
            await waitForFocus(page, picker);
        }),
);

const artist = (page: number, index: number) => ({
    id: `00000000-0000-4000-8000-0000000${page}${String(index).padStart(4, '0')}`,
    name: `Artist ${page}-${index}`,
    disambiguation: null,
    type: 'Group',
    country: null,
});
const album = (page: number, index: number) => ({
    id: `00000000-0000-4000-8000-0000001${page}${String(index).padStart(4, '0')}`,
    title: `Album ${page}-${index}`,
    artist: 'Portrait artist',
    credits: [
        {
            id: '00000000-0000-4000-8000-0000000000a1',
            name: 'Portrait artist',
            joinPhrase: '',
        },
    ],
    year: '2001',
});
/** Enough results that a page of them is taller than the window. */
const results = <T>(make: (page: number, index: number) => T, page: number) =>
    Array.from({ length: 12 }, (_, index) => make(page, index + 1));

/** Opens the Search page with answers that the test chooses and releases. */
async function openSearch(base: string, page: Page) {
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    const requests = heldRequests();
    const search = {
        requests,
        artists: { status: 500 } as Answer,
        albums: { json: { albums: [], nextOffset: null } } as Answer,
        /** The artist requests: the offset, and whether it asks for fresh results. */
        asked: [] as string[],
    };
    await page.route('**/api/artists/search?*', async (route) => {
        const parameters = new URL(route.request().url()).searchParams;
        search.asked.push(
            `${parameters.get('offset')}${parameters.has('refresh') ? ' refresh' : ''}`,
        );
        await requests.hold();
        await route.fulfill(search.artists);
    });
    await page.route('**/api/albums/search?*', (route) =>
        route.fulfill(search.albums),
    );
    await page.goto(`${base}/search`);
    return search;
}

const artistPage = (page: number, nextOffset: number | null, rest = {}) => ({
    json: { artists: results(artist, page), nextOffset, ...rest },
});

test(
    'Search keeps the focus while it searches, and when it fails',
    { timeout: 180_000 },
    () =>
        withDemoApp('pending-button-focus', async (base, page) => {
            const search = await openSearch(base, page);
            const { requests } = search;
            const input = page.getByLabel('Artist or album');
            const button = page.getByRole('button', {
                name: 'Search',
                exact: true,
            });
            const spinner = button.locator('[data-slot="spinner"]');
            const idle = () => spinner.waitFor({ state: 'hidden' });
            await input.fill('focus');

            search.artists = artistPage(1, null);
            await button.focus();
            await page.keyboard.press('Enter');
            await requests.held();
            await expectPendingWithFocus(page, button);
            await pressAgain(page, button);
            requests.releaseNext();
            await page.getByText('12 artists found').waitFor();
            await idle();
            await waitForFocus(page, button);
            assert.deepEqual(search.asked, ['0 refresh']);

            search.artists = failed;
            await page.keyboard.press('Enter');
            await requests.held();
            requests.releaseNext();
            await page.getByText('Could not refresh').waitFor();
            await idle();
            await waitForFocus(page, button);

            // Enter in the field does not search again meanwhile, and someone
            // who has moved on to it stays there.
            await page.keyboard.press('Enter');
            await requests.held();
            await input.focus();
            await page.keyboard.press('Enter');
            requests.releaseNext();
            await page.getByText('Could not refresh').waitFor();
            await idle();
            await waitForFocus(page, input);
            assert.equal(search.asked.length, 3);
        }),
);

test(
    '"Load more" keeps the focus, or passes it on when it goes away',
    { timeout: 180_000 },
    () =>
        withDemoApp('pending-button-focus', async (base, page) => {
            const search = await openSearch(base, page);
            const { requests } = search;
            const input = page.getByLabel('Artist or album');
            const artists = page.getByRole('region', { name: 'Artists' });
            const more = artists.getByRole('button', {
                name: 'Load more artists',
            });
            const result = (name: string) =>
                artists.getByRole('link', { name: `${name} Artist` });
            const inView = (locator: Locator) =>
                locator.evaluate((element) => {
                    const { top, bottom } = element.getBoundingClientRect();
                    return top >= 0 && bottom <= window.innerHeight;
                });
            /** Presses the focused button and answers its request. */
            const press = async (answer: Answer) => {
                search.artists = answer;
                await page.keyboard.press('Enter');
                await requests.held();
                await expectPendingWithFocus(page, more);
                requests.releaseNext();
            };

            search.artists = artistPage(1, 25);
            search.albums = {
                json: { albums: results(album, 1), nextOffset: 25 },
            };
            await input.fill('focus');
            await input.press('Enter');
            await requests.held();
            requests.releaseNext();

            // More pages follow.
            await more.focus();
            await press(artistPage(2, 50));
            await result('Artist 2-1').waitFor();
            await waitForFocus(page, more);

            // A saved page that turns out stale refreshes at once, and the
            // button is unavailable until then.
            await press(
                artistPage(3, 75, {
                    cacheState: 'stale',
                    cachedAt: new Date().toISOString(),
                }),
            );
            await requests.held();
            await artists.getByText('Refreshing').waitFor();
            assert.equal(await more.isDisabled(), true);
            await page.keyboard.press('Enter');
            search.artists = artistPage(3, 75, { cacheState: 'live' });
            requests.releaseNext();
            await artists.getByText('Refreshing').waitFor({ state: 'hidden' });
            await waitForFocus(page, more);
            assert.deepEqual(search.asked, [
                '0 refresh',
                '25',
                '50',
                '50 refresh',
            ]);

            // Retry replaces it after a failure, above the results.
            await press(failed);
            const retry = artists.getByRole('button', {
                name: 'Retry artist search',
            });
            await waitForFocus(page, retry);
            assert.equal(await inView(retry), true);
            search.artists = artistPage(4, 100);
            await page.keyboard.press('Enter');
            await requests.held();
            requests.releaseNext();
            await result('Artist 4-1').waitFor();

            // The last page has no button: its first result has the focus.
            await more.focus();
            await press(artistPage(5, null));
            await waitForFocus(page, result('Artist 5-1'));
            assert.equal(await more.count(), 0);
            assert.equal(await inView(result('Artist 5-1')), true);

            // The same for Albums.
            search.albums = {
                json: { albums: results(album, 2), nextOffset: null },
            };
            const moreAlbums = page.getByRole('button', {
                name: 'Load more albums',
            });
            await moreAlbums.focus();
            await page.keyboard.press('Enter');
            await waitForFocus(
                page,
                page.getByRole('link', { name: /^Album 2-1 / }),
            );

            // A last page without anything new: the last result has the focus.
            search.artists = artistPage(1, 25);
            await input.fill('focus again');
            await input.press('Enter');
            await requests.held();
            requests.releaseNext();
            await more.focus();
            await press(artistPage(1, null));
            await waitForFocus(page, result('Artist 1-12'));

            // Someone who has moved on keeps their place, when the button goes
            // away after the last page and after a failure.
            for (const answer of [artistPage(2, null), failed]) {
                search.artists = artistPage(1, 25);
                await input.press('Enter');
                await requests.held();
                requests.releaseNext();
                await more.focus();
                search.artists = answer;
                await page.keyboard.press('Enter');
                await requests.held();
                await input.focus();
                requests.releaseNext();
                await more.waitFor({ state: 'detached' });
                await waitForFocus(page, input);
            }
        }),
);

test(
    '"Load more" that goes away after a refresh passes the focus on from where it was',
    { timeout: 180_000 },
    () =>
        withDemoApp('pending-button-focus', async (base, page) => {
            const search = await openSearch(base, page);
            const { requests } = search;
            const input = page.getByLabel('Artist or album');
            const artists = page.getByRole('region', { name: 'Artists' });
            const more = artists.getByRole('button', {
                name: 'Load more artists',
            });

            // A typed search shows a saved page, which refreshes at once. The
            // button has the focus meanwhile, and nobody presses it.
            search.artists = artistPage(1, 25, {
                cacheState: 'stale',
                cachedAt: new Date().toISOString(),
            });
            await input.fill('focus');
            await requests.held();
            requests.releaseNext();
            await requests.held();
            await more.focus();
            search.artists = artistPage(1, null, { cacheState: 'live' });
            requests.releaseNext();
            await more.waitFor({ state: 'detached' });

            // Nothing is new, so the last result has it, not the first.
            await waitForFocus(
                page,
                artists.getByRole('link', { name: 'Artist 1-12 Artist' }),
            );
            assert.deepEqual(search.asked, ['0', '0 refresh']);
        }),
);
