import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page, Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';
import { nextFrames } from './support/next-frames.ts';
import { readUntil } from './support/read-until.ts';

type Answer = Parameters<Route['fulfill']>[0];

const DAY = 24 * 60 * 60 * 1000;
const id = (number: number) =>
    `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const artistId = id(900);
const artist = {
    id: artistId,
    name: 'Stored artist',
    disambiguation: null,
    type: 'Group',
    country: null,
};
const album = (number: number) => ({
    id: id(number),
    title: `Album ${number}`,
    artist: artist.name,
    // The highest number comes first.
    year: String(1900 + number),
    credits: [{ id: artistId, name: artist.name, joinPhrase: '' }],
});
const albums = (first: number, last: number) =>
    Array.from({ length: last - first + 1 }, (_, index) =>
        album(first + index),
    );
const stored = (freshFor: number, list = albums(1, 40)) => ({
    ...artist,
    discography: {
        albums: list,
        ineligibleIds: [],
        pseudoOnlyIds: [],
        lostAlbums: false,
        freshFor,
    },
});
const busy = {
    status: 503,
    json: { error: 'MusicBrainz is busy or rate-limiting requests.' },
};

/** Answers the Artist page's requests, recording those for the catalog. */
async function routeArtist(
    page: Page,
    answers: {
        artist: (refresh: boolean) => Answer;
        albums?: (offset: number, load: string | null) => Answer;
    },
) {
    const requests: string[] = [];
    const held = heldRequests();
    const settings = { hold: false };
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    await page.route(`**/api/artists/${artistId}/image`, (route) =>
        route.fulfill({ status: 404 }),
    );
    await page.route(`**/api/artists/${artistId}/eligibility`, (route) =>
        route.fulfill({ json: { ineligibleIds: [], eligibleIds: [] } }),
    );
    await page.route(`**/api/artists/${artistId}*`, (route) => {
        const url = new URL(route.request().url());
        requests.push(`artist${url.search}`);
        return route.fulfill(
            answers.artist(url.searchParams.get('refresh') === '1'),
        );
    });
    await page.route(`**/api/artists/${artistId}/albums?*`, async (route) => {
        const url = new URL(route.request().url());
        requests.push(`albums${url.search}`);
        if (settings.hold) await held.hold();
        // The page may have been left meanwhile.
        await route
            .fulfill(
                answers.albums?.(
                    Number(url.searchParams.get('offset')),
                    url.searchParams.get('load'),
                ) ?? busy,
            )
            .catch(() => {});
    });
    return { requests, held, settings };
}

/** The same pages, of which the last says that Albums came or went meanwhile. */
const changedPages = (offset: number): Answer => ({
    json: {
        albums: offset === 0 ? albums(2, 41) : [album(42)],
        ineligibleIds: [],
        nextOffset: offset === 0 ? 40 : null,
        total: 41,
        changed: offset > 0,
    },
});

/** Two pages: the Albums up to 41 without 1, and then the new 42. */
const updatedPages = (offset: number): Answer => ({
    json: {
        albums: offset === 0 ? albums(2, 41) : [album(42)],
        ineligibleIds: [],
        nextOffset: offset === 0 ? 40 : null,
        total: 41,
    },
});

const card = (page: Page, number: number) =>
    page
        .getByRole('list', { name: 'Discography' })
        .getByRole('link', { name: `Album ${number}`, exact: true });

const refresh = async (page: Page) => {
    await page
        .getByRole('button', { name: `Artist actions for ${artist.name}` })
        .click();
    await page.getByRole('menuitem', { name: 'Refresh discography' }).click();
};

/** Records the first Album in view and its position in every frame. */
const watchPosition = (page: Page) =>
    page.evaluate(() => {
        const cards = [...document.querySelectorAll('.album-card')];
        const first = cards.find(
            (element) => element.getBoundingClientRect().bottom > 0,
        )!;
        const tops: number[] = [];
        const record = () => {
            tops.push(first.getBoundingClientRect().top);
            requestAnimationFrame(record);
        };
        record();
        Object.assign(window, { recordedTops: tops });
        return first.querySelector('strong')!.textContent;
    });
const recordedTops = (page: Page) =>
    page.evaluate(
        () => (window as unknown as { recordedTops: number[] }).recordedTops,
    );

test(
    'a stored discography is shown at once and updated without disturbing the page',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('stored-discography', async (base, page) => {
            page.setDefaultTimeout(10_000);
            await page.setViewportSize({ width: 1280, height: 800 });
            const url = `${base}/artists/${artistId}`;

            await t.test('a fresh one asks for no pages', async () => {
                const { requests } = await routeArtist(page, {
                    artist: () => ({ json: stored(DAY) }),
                });
                await page.goto(url);
                await card(page, 40).waitFor();
                await page
                    .getByRole('heading', { name: artist.name })
                    .waitFor();
                await page.getByText('Discography complete.').waitFor();
                await nextFrames(page);
                assert.deepEqual(requests, ['artist']);
            });

            await t.test(
                'a stored one says that it lost an Album',
                async () => {
                    const value = stored(DAY);
                    value.discography.lostAlbums = true;
                    await routeArtist(page, {
                        artist: () => ({ json: value }),
                    });
                    await page.goto(url);
                    await page
                        .getByText(
                            'Discography loaded. Some albums from MusicBrainz could not be read.',
                        )
                        .waitFor();
                },
            );

            for (const width of [1280, 390])
                await t.test(
                    `an old one changes in one step, without a jump, at ${width}`,
                    async () => {
                        const { requests, held, settings } = await routeArtist(
                            page,
                            {
                                artist: (again) => ({
                                    json: again
                                        ? {
                                              ...artist,
                                              name: 'Renamed artist',
                                              load: 'one',
                                          }
                                        : stored(0),
                                }),
                                albums: updatedPages,
                            },
                        );
                        settings.hold = true;
                        await page.setViewportSize({ width, height: 700 });
                        await page.goto(url);
                        await card(page, 40).waitFor();
                        await held.held();
                        // The update shows nothing of itself.
                        await page.getByText('Discography complete.').waitFor();
                        assert.equal(
                            await page
                                .locator('[data-slot="browse-card-skeletons"]')
                                .count(),
                            0,
                        );
                        await page
                            .getByText('Saved album status checked.')
                            .waitFor();
                        await card(page, 20).scrollIntoViewIfNeeded();
                        await page.mouse.move(width / 2, 300);
                        await page.mouse.wheel(0, 30);
                        const before = await page.evaluate(
                            () => window.scrollY,
                        );
                        await page.waitForFunction(
                            (top) => window.scrollY !== top,
                            before,
                        );
                        await nextFrames(page);
                        const title = await watchPosition(page);
                        held.releaseNext();
                        await held.held();
                        assert.equal(await card(page, 41).count(), 0);
                        held.releaseNext();
                        await card(page, 42).waitFor({ state: 'attached' });
                        // Longer than the list's animation would take.
                        const start = (await recordedTops(page)).length;
                        const tops = await readUntil(
                            () => recordedTops(page),
                            (found) => found.length > start + 30,
                        );
                        assert.ok(
                            Math.max(...tops) - Math.min(...tops) < 1.5,
                            `${title} moved: ${[...new Set(tops)].join(', ')}`,
                        );
                        await card(page, 41).waitFor({ state: 'attached' });
                        assert.equal(await card(page, 1).count(), 0);
                        assert.equal(
                            await page
                                .getByRole('list', { name: 'Discography' })
                                .getByRole('listitem')
                                .count(),
                            41,
                        );
                        await page
                            .getByRole('heading', { name: 'Renamed artist' })
                            .waitFor({ state: 'attached' });
                        assert.equal(
                            await page
                                .getByText('Discography refreshed')
                                .count(),
                            0,
                        );
                        assert.deepEqual(requests, [
                            'artist',
                            'artist?refresh=1',
                            'albums?offset=0&load=one',
                            'albums?offset=40&load=one',
                        ]);
                    },
                );

            await t.test(
                'a failed update shows nothing, and the next visit tries again',
                async () => {
                    let fail = true;
                    const { requests } = await routeArtist(page, {
                        artist: (again) => ({
                            json: again
                                ? { ...artist, load: 'one' }
                                : stored(0),
                        }),
                        albums: (offset) =>
                            fail && offset > 0 ? busy : updatedPages(offset),
                    });
                    await page.setViewportSize({ width: 1280, height: 800 });
                    await page.goto(url);
                    await card(page, 40).waitFor();
                    await readUntil(
                        async () => requests.length,
                        (count) => count === 4,
                    );
                    await nextFrames(page);
                    await page.getByText('Discography complete.').waitFor();
                    assert.equal(
                        await page
                            .locator('section')
                            .getByRole('alert')
                            .count(),
                        0,
                    );
                    assert.equal(await card(page, 41).count(), 0);
                    await card(page, 1).waitFor({ state: 'attached' });

                    fail = false;
                    await page.getByRole('link', { name: 'Back' }).click();
                    await page.waitForURL(`${base}/`);
                    await page.goBack();
                    await card(page, 42).waitFor();
                    // It leaves with an animation.
                    await card(page, 1).waitFor({ state: 'detached' });
                },
            );

            await t.test(
                'an update that met a change at MusicBrainz shows nothing',
                async () => {
                    const { requests } = await routeArtist(page, {
                        artist: (again) => ({
                            json: again
                                ? { ...artist, load: 'one' }
                                : stored(0),
                        }),
                        albums: changedPages,
                    });
                    await page.goto(url);
                    await card(page, 40).waitFor();
                    await readUntil(
                        async () => requests.length,
                        (count) => count === 4,
                    );
                    await nextFrames(page);
                    await page.getByText('Discography complete.').waitFor();
                    assert.equal(await card(page, 41).count(), 0);
                    await card(page, 1).waitFor({ state: 'attached' });
                    assert.equal(requests.length, 4);
                },
            );

            await t.test(
                'a first load that met a change is updated once, and not without end',
                async () => {
                    const { requests, held, settings } = await routeArtist(
                        page,
                        {
                            artist: (again) => ({
                                json: {
                                    ...artist,
                                    load: again ? 'again' : 'first',
                                },
                            }),
                            albums: (offset, load) => {
                                settings.hold = load === 'first' && offset > 0;
                                return changedPages(offset);
                            },
                        },
                    );
                    await page.goto(url);
                    // What the load found is shown while the update runs.
                    await held.held();
                    await card(page, 42).waitFor();
                    await page.getByText('Discography complete.').waitFor();
                    settings.hold = false;
                    held.releaseAll();
                    await readUntil(
                        async () => requests.length,
                        (count) => count >= 6,
                    );
                    await nextFrames(page);
                    await card(page, 42).waitFor();
                    await page.getByText('Discography complete.').waitFor();
                    assert.deepEqual(requests, [
                        'artist',
                        'albums?offset=0&load=first',
                        'albums?offset=40&load=first',
                        'artist?refresh=1',
                        'albums?offset=0&load=again',
                        'albums?offset=40&load=again',
                    ]);
                },
            );

            await t.test(
                'a refresh that fails or is interrupted leaves the stored one',
                async () => {
                    const { requests, held, settings } = await routeArtist(
                        page,
                        {
                            artist: (again) => ({
                                json: again
                                    ? { ...artist, load: 'one' }
                                    : stored(DAY),
                            }),
                            albums: () => busy,
                        },
                    );
                    await page.goto(url);
                    await card(page, 40).waitFor();
                    await refresh(page);
                    await page
                        .getByText('Discography refresh failed.')
                        .waitFor();
                    await page
                        .getByRole('alert')
                        .getByText(busy.json.error)
                        .waitFor();
                    assert.deepEqual(requests, [
                        'artist',
                        'artist?refresh=1',
                        'albums?offset=0&load=one',
                    ]);
                    await card(page, 40).waitFor();
                    settings.hold = true;
                    await page
                        .getByRole('button', { name: 'Retry', exact: true })
                        .click();
                    await held.held();
                    await page.reload();
                    await page.getByText('Discography complete.').waitFor();
                    await card(page, 1).waitFor({ state: 'attached' });
                    held.releaseAll();
                },
            );

            await t.test(
                'a load that the server no longer has starts over by itself',
                async () => {
                    let loads = 0;
                    const { requests } = await routeArtist(page, {
                        artist: () => {
                            loads += 1;
                            return {
                                json: { ...artist, load: `load-${loads}` },
                            };
                        },
                        albums: (offset, load) =>
                            load === 'load-1' && offset > 0
                                ? { status: 409, json: { error: 'Expired.' } }
                                : updatedPages(offset),
                    });
                    await page.goto(url);
                    await card(page, 42).waitFor();
                    await page.getByText('Discography complete.').waitFor();
                    assert.equal(await page.getByText('Expired.').count(), 0);
                    assert.deepEqual(requests, [
                        'artist',
                        'albums?offset=0&load=load-1',
                        'albums?offset=40&load=load-1',
                        'artist',
                        'albums?offset=0&load=load-2',
                        'albums?offset=40&load=load-2',
                    ]);
                },
            );
        }),
);
