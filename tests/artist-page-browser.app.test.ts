import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page, Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';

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
