import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { fitsWindow } from './support/fits-window.ts';
import { nextFrames } from './support/next-frames.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';
import { transitionDone } from './support/transition-done.ts';

const phone = { width: 390, height: 844 };

const bar = (page: Page) =>
    page.getByRole('navigation', { name: 'Main navigation' });
const link = (page: Page, name: string) =>
    bar(page).getByRole('link', { name, exact: true });
const albumLinks = (page: Page) => page.locator('main a[href^="/albums/"]');

/** Opens the Library and waits for its Albums and counts. */
async function openLibrary(page: Page, base: string) {
    await page.goto(base);
    await albumLinks(page).first().waitFor();
    await link(page, 'Wishlist').getByText(/^\d+$/u).waitFor();
}

/** Waits until no animation moves the page; endless ones may go on. */
function animationsDone(page: Page) {
    return page.waitForFunction(() =>
        document
            .getAnimations()
            .every(
                ({ effect, playState }) =>
                    playState !== 'running' ||
                    effect?.getComputedTiming().endTime === Infinity,
            ),
    );
}

/** Whether nothing covers the middle of the bar. */
function isBarOnTop(page: Page) {
    // A dialog hides the bar from its role, so this finds it by its tag.
    return page.locator('nav:visible').evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);
        return element.contains(top);
    });
}

test(
    'phones navigate with a bar at the bottom of the window',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('phone-navigation', async (base, page) => {
            await page.setViewportSize(phone);

            await t.test('its links open the pages', async () => {
                await openLibrary(page, base);
                assert.equal(
                    await link(page, 'Library').getAttribute('aria-current'),
                    'page',
                );
                await link(page, 'Wishlist').click();
                await page.waitForURL(`${base}/wishlist`);
                await bar(page)
                    .locator('a[aria-current="page"]')
                    .getByText('Wishlist')
                    .waitFor();
                await link(page, 'Search').press('Enter');
                await page.waitForURL(`${base}/search`);
                await page
                    .getByRole('banner')
                    .getByRole('link', { name: 'Discfolio' })
                    .click();
                await page.waitForURL(`${base}/`);
            });

            await t.test('it floats while the brand scrolls away', async () => {
                await openLibrary(page, base);
                const brand = page.getByRole('banner');
                const [box, library, wishlist, search] = await readBoxes(
                    bar(page),
                    link(page, 'Library'),
                    link(page, 'Wishlist'),
                    link(page, 'Search'),
                );
                assert.ok(box && library && wishlist && search);
                assert.equal(box.x, 12);
                assert.equal(box.width, phone.width - 24);
                assert.equal(box.y + box.height, phone.height - 12);
                for (const item of [library, wishlist, search]) {
                    assert.equal(item.height, 56);
                    assert.ok(Math.abs(item.width - library.width) < 0.1);
                }
                await page.evaluate(() => window.scrollTo(0, 600));
                const [scrolled, header] = await readBoxes(bar(page), brand);
                assert.deepEqual(scrolled, box);
                assert.ok(header && header.y + header.height < 0);
            });

            await t.test(
                'it serves every width below the sidebar',
                async () => {
                    for (const width of [320, 480, 640, 767]) {
                        await page.setViewportSize({ width, height: 800 });
                        await openLibrary(page, base);
                        assert.equal(await fitsWindow(page), true);
                        const [box, item] = await readBoxes(
                            bar(page),
                            link(page, 'Library'),
                        );
                        assert.equal(box?.width, width - 24);
                        assert.equal(
                            item?.height,
                            56,
                            'the count fits its row',
                        );
                    }
                    await page.setViewportSize({ width: 768, height: 800 });
                    await page
                        .getByRole('button', { name: 'Sidebar', exact: true })
                        .waitFor();
                    assert.equal(await bar(page).count(), 1);
                    await page.setViewportSize(phone);
                },
            );

            await t.test('a loading or failed count says so', async () => {
                let release = () => {};
                const held = new Promise<void>((resolve) => {
                    release = resolve;
                });
                await page.route(`${base}/api/library`, async (route) => {
                    await held;
                    await route.continue();
                });
                await page.route(`${base}/api/wishlist`, (route) =>
                    route.fulfill({ status: 500, json: { error: 'Failed' } }),
                );
                await page.goto(`${base}/search`);
                const library = link(page, 'Library');
                await library.locator('[data-slot="skeleton"]').waitFor();
                await link(page, 'Wishlist').getByText('—').waitFor();
                const [loading] = await readBoxes(library.locator('svg'));
                release();
                await library.getByText(/^\d+$/u).waitFor();
                const [loaded] = await readBoxes(library.locator('svg'));
                assert.deepEqual(loaded, loading, 'the icon does not move');
                await page.unroute(`${base}/api/library`);
                await page.unroute(`${base}/api/wishlist`);
            });
        }),
);

test('nothing ends up behind the bottom bar', { timeout: 180_000 }, (t) =>
    withDemoApp('phone-navigation-cover', async (base, page) => {
        await page.setViewportSize(phone);
        await openLibrary(page, base);
        const album = await albumLinks(page).first().getAttribute('href');
        const artist = await page
            .locator('main a[href^="/artists/"]')
            .first()
            .getAttribute('href');
        assert.ok(album && artist);

        for (const width of [390, 640])
            for (const path of ['/', '/wishlist', '/search', album, artist])
                await t.test(`${path} at ${width}`, async () => {
                    await page.setViewportSize({ width, height: 844 });
                    await page.goto(`${base}${path}`);
                    await page
                        .locator('main')
                        .getByRole('heading', { level: 1 })
                        .waitFor();
                    if (path === '/' || path === '/wishlist')
                        await albumLinks(page).first().waitFor();
                    // The end of the page.
                    const gap = await readUntil(
                        () =>
                            bar(page).evaluate((element) => {
                                window.scrollTo(
                                    0,
                                    document.documentElement.scrollHeight,
                                );
                                const end =
                                    document.querySelector(
                                        'main',
                                    )?.lastElementChild;
                                if (!end) return -1;
                                return (
                                    element.getBoundingClientRect().top -
                                    end.getBoundingClientRect().bottom
                                );
                            }),
                        (value) => value > 0,
                    );
                    assert.ok(gap > 0, `the end is ${gap}px above`);
                    // A card that a list animation still moves is not yet where
                    // focus scrolls to.
                    await animationsDone(page);
                    // Each control, focused from the top of the page.
                    const covered = await bar(page).evaluate(
                        async (element) => {
                            // A list that moves to its place while albums load is
                            // not where it ends up. Endless ones only pulse.
                            const moving = () =>
                                document
                                    .getAnimations()
                                    .filter(
                                        ({ effect, playState }) =>
                                            playState === 'running' &&
                                            effect?.getComputedTiming()
                                                .endTime !== Infinity,
                                    );
                            while (moving().length)
                                await Promise.allSettled(
                                    moving().map(({ finished }) => finished),
                                );
                            window.scrollTo(0, 0);
                            const { top } = element.getBoundingClientRect();
                            return [
                                ...document.querySelectorAll<HTMLElement>(
                                    'main :is(a[href], button, input, select, summary)',
                                ),
                            ]
                                .filter((control) => {
                                    control.focus();
                                    return (
                                        document.activeElement === control &&
                                        control.getBoundingClientRect().bottom >
                                            top
                                    );
                                })
                                .map((control) => control.outerHTML);
                        },
                    );
                    assert.deepEqual(covered, []);
                });

        await t.test(
            'a field stays clear when a keyboard shrinks the window',
            async () => {
                await page.setViewportSize(phone);
                await openLibrary(page, base);
                const field = page.getByRole('searchbox');
                await field.focus();
                await page.setViewportSize({ width: 390, height: 400 });
                await field.pressSequentially('a');
                const [input, box] = await readBoxes(field, bar(page));
                assert.ok(input && box);
                assert.ok(input.y >= 0);
                assert.ok(input.y + input.height <= box.y);
            },
        );

        await t.test('menus and dialogs open over it', async () => {
            await page.setViewportSize(phone);
            await page.goto(`${base}${album}`);
            assert.equal(await isBarOnTop(page), true);
            await page.getByRole('button', { name: 'Album actions' }).click();
            await page.getByRole('menuitem', { name: 'View metadata' }).click();
            await page.getByRole('dialog').waitFor();
            assert.equal(await isBarOnTop(page), false);
            await page.keyboard.press('Escape');
            await page.getByRole('dialog').waitFor({ state: 'detached' });

            // A menu near the bottom of a short window reaches the bar.
            await page.setViewportSize({ width: 390, height: 300 });
            await page.getByRole('button', { name: 'Album actions' }).click();
            const item = page.getByRole('menuitem').last();
            await item.click({ trial: true });
            await page.keyboard.press('Escape');
            await page.setViewportSize(phone);
        });

        await t.test('it stays on top while pages change', async () => {
            await openLibrary(page, base);
            await transitionDone(page);
            const groups = await page.evaluate(async () => {
                const transition = document.startViewTransition(() => {});
                await transition.ready;
                const names = document
                    .getAnimations()
                    .map(({ effect }) =>
                        effect instanceof KeyframeEffect
                            ? effect.pseudoElement
                            : null,
                    );
                transition.skipTransition();
                return names;
            });
            assert.ok(
                groups.some((name) => name?.includes('(main-navigation)')),
                'the bar is a group of its own, not under the page',
            );
        });

        await t.test('it keeps clear of the safe areas', async () => {
            const session = await page.context().newCDPSession(page);
            await session.send('Emulation.setSafeAreaInsetsOverride', {
                insets: { top: 40, bottom: 34, left: 20, right: 20 },
            });
            await openLibrary(page, base);
            assert.match(
                (await page
                    .locator('meta[name="viewport"]')
                    .getAttribute('content')) ?? '',
                /viewport-fit=cover/u,
            );
            await nextFrames(page);
            const [box, brand, heading] = await readBoxes(
                bar(page),
                page.getByRole('banner').getByRole('link'),
                page.getByRole('heading', { level: 1 }),
            );
            assert.ok(box && brand && heading);
            assert.equal(box.y + box.height, phone.height - 34 - 12);
            assert.equal(box.x, 20 + 12);
            assert.equal(box.width, phone.width - 2 * (20 + 12));
            assert.ok(brand.y >= 40);
            assert.equal(heading.x, 20 + 20);
            await page.setViewportSize({ width: 844, height: 390 });
            const [sidebar] = await readBoxes(
                page.locator('[data-slot="sidebar"]'),
            );
            assert.equal(sidebar?.x, 20);
            assert.equal(await fitsWindow(page), true);
        });
    }),
);
