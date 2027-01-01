import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { fitsWindow } from './support/fits-window.ts';
import { heldRequests } from './support/held-requests.ts';
import { nextFrames } from './support/next-frames.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';

const DAY = 24 * 60 * 60 * 1000;
const id = (number: number) =>
    `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const artistId = id(700);
const artistUrl = `**/api/artists/${artistId}`;
const albums = Array.from({ length: 30 }, (_, index) => ({
    id: id(710 + index),
    title: `Album ${index + 1}`,
    artist: 'Described artist',
    year: '2001',
    credits: [{ id: artistId, name: 'Described artist', joinPhrase: '' }],
}));
const artist = {
    id: artistId,
    name: 'Described artist',
    disambiguation: null,
    type: 'Group',
    country: 'GB',
};
const sentence =
    'The band formed in a small town and has toured the world many times since. ';
const long = {
    text: [6, 5, 4].map((count) => sentence.repeat(count).trim()).join(' \n'),
    title: 'Described artist',
    url: 'https://en.wikipedia.org/wiki/Described_artist',
};
const short = { ...long, text: 'A band.' };

type Answer = { description?: typeof long | null; descriptionDue?: boolean };

/** Answers the page from storage, with what is known of the description. */
async function routeArtist(page: Page, known: () => Answer) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    await page.route(`${artistUrl}*`, (route) =>
        route.fulfill({
            json: {
                ...artist,
                descriptionDue: false,
                ...known(),
                ...(route.request().url().includes('refresh=1')
                    ? { load: 'one' }
                    : {
                          discography: {
                              albums,
                              ineligibleIds: [],
                              pseudoOnlyIds: [],
                              lostAlbums: false,
                              freshFor: DAY,
                          },
                      }),
            },
        }),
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
    'the Artist description is shown, shortened and credited',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('artist-description', async (base, page) => {
            page.setDefaultTimeout(10_000);
            const card = page.getByRole('region', { name: 'Artist details' });
            const description = card.locator(
                '[data-slot="artist-description"]',
            );
            const text = description.locator('[data-shortened]');
            const more = card.getByRole('button', { name: 'Read more' });
            const less = card.getByRole('button', { name: 'Show less' });
            const skeletons = card.locator('[data-slot="skeleton"]');
            const album = (number: number) =>
                page
                    .getByRole('list', { name: 'Discography' })
                    .getByRole('link', {
                        name: `Album ${number}`,
                        exact: true,
                    });
            const open = async () => {
                await page.goto(`${base}/artists/${artistId}`);
                await page.getByText('Discography complete.').waitFor();
            };
            const height = async () => (await readBoxes(text))[0]!.height;
            const moving = () =>
                text.evaluate((element) => element.getAnimations().length);
            const settled = () => readUntil(moving, (count) => count === 0);
            const lineHeight = () =>
                text.evaluate((element) =>
                    Number.parseFloat(getComputedStyle(element).lineHeight),
                );
            const near = (actual: number, expected: number, what: string) =>
                assert.ok(
                    Math.abs(actual - expected) <= 1,
                    `${what}: ${actual} instead of ${expected}`,
                );
            await page.setViewportSize({ width: 1280, height: 900 });

            await t.test(
                'a long one opens and closes by keyboard',
                async () => {
                    await routeArtist(page, () => ({ description: long }));
                    await open();
                    await more.waitFor();
                    near(
                        await height(),
                        4 * (await lineHeight()),
                        'four lines',
                    );
                    // All of it is there for a screen reader.
                    assert.deepEqual(
                        await text.getByRole('paragraph').allTextContents(),
                        long.text.split('\n'),
                    );
                    assert.equal(
                        await more.getAttribute('aria-expanded'),
                        'false',
                    );
                    assert.equal(
                        await more.getAttribute('aria-controls'),
                        await text.getAttribute('id'),
                    );
                    await more.focus();
                    await page.keyboard.press('Enter');
                    assert.equal(
                        await less.getAttribute('aria-expanded'),
                        'true',
                    );
                    assert.equal(
                        await less.evaluate(
                            (element) => element === document.activeElement,
                        ),
                        true,
                    );
                    await settled();
                    assert.ok((await height()) > 12 * (await lineHeight()));
                    await page.keyboard.press('Space');
                    await more.waitFor();
                    await settled();
                    near(
                        await height(),
                        4 * (await lineHeight()),
                        'closed again',
                    );
                },
            );

            await t.test('its height changes over 250ms', async () => {
                for (const button of [more, less]) {
                    await button.click();
                    const timing = await text.evaluate((element) =>
                        element.getAnimations().map((animation) => {
                            const { duration, easing } =
                                animation.effect!.getComputedTiming();
                            const frames = (
                                animation.effect as KeyframeEffect
                            ).getKeyframes();
                            return [duration, easing, frames[0]!.easing];
                        }),
                    );
                    // It may have ended already on a busy machine.
                    if (timing.length)
                        assert.equal(timing[0]![0], 250, String(timing));
                    await settled();
                }
                await page.emulateMedia({ reducedMotion: 'reduce' });
                const closed = await height();
                await more.click();
                assert.equal(await moving(), 0);
                assert.ok((await height()) > closed * 2);
                await less.click();
                assert.equal(await moving(), 0);
                assert.equal(await height(), closed);
                await page.emulateMedia({ reducedMotion: null });
            });

            await t.test('the credit', async () => {
                const credit = description.getByText('Text from');
                assert.equal(
                    await credit.textContent(),
                    'Text from Wikipedia · CC BY-SA 4.0',
                );
                assert.equal(
                    await credit
                        .getByRole('link', { name: 'Wikipedia' })
                        .getAttribute('href'),
                    long.url,
                );
                assert.equal(
                    await credit
                        .getByRole('link', { name: 'CC BY-SA 4.0' })
                        .getAttribute('href'),
                    'https://creativecommons.org/licenses/by-sa/4.0/',
                );
                assert.equal(
                    await credit.evaluate(
                        (element) => getComputedStyle(element).fontSize,
                    ),
                    '10px',
                );
            });

            await t.test(
                '"Read more" comes and goes with the width',
                async () => {
                    // Three lines at 1280, more than four at 390.
                    const some = { ...long, text: sentence.repeat(3).trim() };
                    await routeArtist(page, () => ({ description: some }));
                    await open();
                    await description.waitFor();
                    assert.equal(await more.count(), 0);
                    await page.setViewportSize({ width: 390, height: 900 });
                    await more.waitFor();
                    assert.equal(await fitsWindow(page), true);
                    await more.click();
                    await less.waitFor();
                    await settled();
                    await page.setViewportSize({ width: 1280, height: 900 });
                    await less.waitFor({ state: 'detached' });
                    assert.equal(await more.count(), 0);
                    await page.evaluate(() => {
                        document.documentElement.style.fontSize = '32px';
                    });
                    await page.setViewportSize({ width: 390, height: 900 });
                    await less.waitFor();
                    assert.equal(await fitsWindow(page), true);
                    await page.setViewportSize({ width: 1280, height: 900 });
                },
            );

            await t.test('a short one and none', async () => {
                await routeArtist(page, () => ({ description: short }));
                await open();
                await description.getByText('A band.').waitFor();
                assert.equal(await more.count(), 0);
                await description.getByText('Text from Wikipedia').waitFor();
                // Stacked, so that the card ends below its text.
                await page.setViewportSize({ width: 390, height: 900 });
                await routeArtist(page, () => ({ description: null }));
                await open();
                assert.equal(await description.count(), 0);
                assert.equal(await skeletons.count(), 0);
                const [outer, details] = await readBoxes(
                    card,
                    card.getByText('Group · GB'),
                );
                near(
                    outer!.y + outer!.height - details!.y - details!.height,
                    17,
                    'only the padding and border below the details',
                );
                await page.setViewportSize({ width: 1280, height: 900 });
            });

            await t.test(
                'one that is not known yet delays nothing else',
                async () => {
                    await routeArtist(page, () => ({ descriptionDue: true }));
                    const held = heldRequests();
                    await page.route(
                        `${artistUrl}/description`,
                        async (route) => {
                            await held.hold();
                            await route.fulfill({
                                json: { description: long },
                            });
                        },
                    );
                    await open();
                    await held.held();
                    await card.getByRole('heading').waitFor();
                    await card
                        .getByRole('img', { name: 'Artist image missing' })
                        .waitFor();
                    await album(1).waitFor();
                    assert.equal(await skeletons.count(), 4);
                    const [line] = await readBoxes(skeletons.first());
                    held.releaseAll();
                    await more.waitFor();
                    assert.equal(await skeletons.count(), 0);
                    const [first] = await readBoxes(text);
                    near(
                        first!.y,
                        line!.y,
                        'the text takes the place of its Skeleton',
                    );
                },
            );

            await t.test('the Skeleton goes after 3 seconds', async () => {
                await routeArtist(page, () => ({ descriptionDue: true }));
                const held = heldRequests();
                await page.route(`${artistUrl}/description`, async (route) => {
                    await held.hold();
                    await route.fulfill({ json: { description: short } });
                });
                await open();
                await held.held();
                await skeletons.first().waitFor();
                await skeletons.first().waitFor({ state: 'detached' });
                held.releaseAll();
                await description.getByText('A band.').waitFor();
            });

            await t.test(
                'a failure shows nothing, keeps the text, and is tried again',
                async () => {
                    let known: Answer = { descriptionDue: true };
                    let asked = 0;
                    const ended: string[] = [];
                    for (const event of ['requestfinished', 'requestfailed'])
                        page.on(event as 'requestfinished', (request) =>
                            ended.push(request.url()),
                        );
                    await routeArtist(page, () => known);
                    await page.route(`${artistUrl}/description`, (route) => {
                        asked += 1;
                        // The server cannot reach MusicBrainz and answers 503.
                        // An answer of the test would end by itself.
                        return route.continue();
                    });
                    const answer = page.waitForResponse(
                        `${artistUrl}/description`,
                    );
                    await open();
                    assert.equal((await answer).status(), 503);
                    assert.equal(asked, 1);
                    await skeletons.first().waitFor({ state: 'detached' });
                    assert.ok(
                        await readUntil(
                            async () =>
                                ended.some((url) =>
                                    url.endsWith('/description'),
                                ),
                            Boolean,
                        ),
                        'the failed request stays open',
                    );
                    assert.equal(await description.count(), 0);
                    assert.equal(
                        await page.getByRole('main').getByRole('alert').count(),
                        0,
                    );
                    known = { description: short, descriptionDue: true };
                    await open();
                    await readUntil(
                        async () => asked,
                        (count) => count === 2,
                    );
                    await nextFrames(page);
                    await description.getByText('A band.').waitFor();
                },
            );

            for (const failed of [true, false])
                await t.test(
                    `returning from an Album finds the same place ${failed ? 'after a failure' : 'while it is looked for'}`,
                    async () => {
                        await page.setViewportSize({ width: 390, height: 500 });
                        await routeArtist(page, () => ({
                            descriptionDue: true,
                        }));
                        await page.route('**/api/albums/**', (route) =>
                            route.fulfill({
                                status: 503,
                                json: { error: 'Busy.' },
                            }),
                        );
                        const held = heldRequests();
                        await page.route(
                            `${artistUrl}/description`,
                            async (route) => {
                                await held.hold();
                                // The page may have been left meanwhile.
                                await route
                                    .fulfill({ status: 503, json: {} })
                                    .catch(() => {});
                            },
                        );
                        await open();
                        await held.held();
                        if (failed) {
                            held.releaseAll();
                            await skeletons
                                .first()
                                .waitFor({ state: 'detached' });
                        }
                        await album(3).scrollIntoViewIfNeeded();
                        const top = async () =>
                            (await readBoxes(album(3)))[0]!.y;
                        const before = await top();
                        await album(3).click();
                        await page.waitForURL('**/albums/**');
                        held.releaseAll();
                        await page.goBack();
                        await held.held();
                        const stays = (found: number) =>
                            Math.abs(found - before) <= 1;
                        near(await readUntil(top, stays, 2000), before, 'back');
                        held.releaseAll();
                        await skeletons.first().waitFor({ state: 'detached' });
                        await nextFrames(page);
                        near(await top(), before, 'after the answer');
                    },
                );
            await page.setViewportSize({ width: 1280, height: 900 });

            await t.test('a refresh fetches it again', async () => {
                let known: Answer = { description: short };
                await routeArtist(page, () => known);
                const held = heldRequests();
                await page.route(`${artistUrl}/description`, async (route) => {
                    await held.hold();
                    await route.fulfill({ json: { description: long } });
                });
                await open();
                await description.getByText('A band.').waitFor();
                known = { description: short, descriptionDue: true };
                await page
                    .getByRole('button', { name: 'Artist actions for' })
                    .click();
                await page
                    .getByRole('menuitem', { name: 'Refresh discography' })
                    .click();
                await held.held();
                await page.getByText('Discography refreshed.').waitFor();
                await description.getByText('A band.').waitFor();
                assert.equal(await skeletons.count(), 0);
                held.releaseAll();
                await more.waitFor();
            });

            await t.test(
                'one that arrives while the Albums are read moves none of them',
                async () => {
                    await page.setViewportSize({ width: 390, height: 700 });
                    await routeArtist(page, () => ({ descriptionDue: true }));
                    const held = heldRequests();
                    await page.route(
                        `${artistUrl}/description`,
                        async (route) => {
                            await held.hold();
                            await route.fulfill({
                                json: { description: long },
                            });
                        },
                    );
                    await open();
                    await held.held();
                    await skeletons.first().waitFor({ state: 'detached' });
                    await page.mouse.move(200, 300);
                    await page.mouse.wheel(0, 1500);
                    await page.waitForFunction(() => window.scrollY >= 1500);
                    await nextFrames(page);
                    const top = async () => (await readBoxes(album(15)))[0]!.y;
                    const before = await top();
                    held.releaseAll();
                    await more.waitFor({ state: 'attached' });
                    await nextFrames(page);
                    near(await top(), before, 'an Album in view');
                },
            );

            await t.test(
                'closing one that starts above the window shows its start',
                async () => {
                    await routeArtist(page, () => ({ description: long }));
                    await page.setViewportSize({ width: 390, height: 500 });
                    await open();
                    await more.click();
                    await settled();
                    await less.evaluate((button) =>
                        button.scrollIntoView({ block: 'end' }),
                    );
                    assert.ok((await readBoxes(text))[0]!.y < 0);
                    await less.click();
                    await settled();
                    const [start, button] = await readBoxes(text, more);
                    assert.ok(start!.y >= 0 && button!.y < 500);
                },
            );

            await t.test(
                'returning from an Album finds an opened one open, at the same place',
                async () => {
                    await page.setViewportSize({ width: 1280, height: 700 });
                    await page.route('**/api/albums/**', (route) =>
                        route.fulfill({
                            status: 503,
                            json: { error: 'Busy.' },
                        }),
                    );
                    await open();
                    await more.click();
                    await settled();
                    await album(20).scrollIntoViewIfNeeded();
                    const scroll = await page.evaluate(() => window.scrollY);
                    assert.ok(scroll > 0);
                    await album(20).click();
                    await page.waitForURL('**/albums/**');
                    await page.goBack();
                    await less.waitFor({ state: 'attached' });
                    assert.equal(
                        await readUntil(
                            () => page.evaluate(() => window.scrollY),
                            (found) => found === scroll,
                            2000,
                        ),
                        scroll,
                    );
                },
            );
        }),
);
