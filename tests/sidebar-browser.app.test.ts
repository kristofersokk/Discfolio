import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { fitsWindow } from './support/fits-window.ts';
import { nextFrames } from './support/next-frames.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';

const toggle = (page: Page) =>
    page.getByRole('button', { name: 'Sidebar', exact: true });
const link = (page: Page, name: string) =>
    page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name, exact: true });
const sidebar = (page: Page) => page.locator('[data-slot="sidebar"]');

/** Waits until the toggle announces the state. */
async function expectExpanded(page: Page, expanded: boolean) {
    await page
        .getByRole('button', { name: 'Sidebar', exact: true, expanded })
        .waitFor();
}

/** The width the sidebar takes of the layout once it has stopped moving. */
async function settledWidth(page: Page) {
    return sidebar(page).evaluate(async (element) => {
        await Promise.all(
            element.getAnimations().map((animation) => animation.finished),
        );
        return element.getBoundingClientRect().width;
    });
}

const expandedWidth = 15.5 * 16;
const collapsedWidth = 5 * 16;

test(
    'the sidebar collapses, by button and by Ctrl+B, and is remembered',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('sidebar-browser', async (base, page) => {
            await page.setViewportSize({ width: 1280, height: 900 });

            await t.test('the toggle collapses and expands it', async () => {
                await page.goto(base);
                await link(page, 'Library').getByText('Library').waitFor();
                await expectExpanded(page, true);
                assert.equal(await settledWidth(page), expandedWidth);
                const [before] = await readBoxes(toggle(page));

                await toggle(page).click();
                await expectExpanded(page, false);
                assert.equal(await settledWidth(page), collapsedWidth);
                const [after] = await readBoxes(toggle(page));
                assert.deepEqual(after, before, 'the toggle stays in place');
                assert.equal(
                    await link(page, 'Library').getByText('Library').count(),
                    0,
                );
                assert.equal(
                    await link(page, 'Library').getAttribute('aria-current'),
                    'page',
                );
                assert.equal(await fitsWindow(page), true);

                await toggle(page).press('Enter');
                await expectExpanded(page, true);
                assert.equal(await settledWidth(page), expandedWidth);
            });

            await t.test("the toggle's ring stays off the mark", async () => {
                await page.goto(base);
                await expectExpanded(page, true);
                // Keyboard input first, so that the focus shows its ring.
                await page.keyboard.press('Tab');
                await toggle(page).focus();
                for (const expanded of [true, false]) {
                    await expectExpanded(page, expanded);
                    await settledWidth(page);
                    const ring = await toggle(page).evaluate((button) => {
                        const style = getComputedStyle(button);
                        const own = button.getBoundingClientRect();
                        const brand = document
                            .querySelector(
                                '[data-slot="sidebar"] a[aria-label="Discfolio"]',
                            )!
                            .getBoundingClientRect();
                        return {
                            visible: style.outlineStyle !== 'none',
                            /** How far it reaches outside the button. */
                            reach:
                                parseFloat(style.outlineOffset) +
                                parseFloat(style.outlineWidth),
                            /** Beside the mark when expanded, else above it. */
                            gap: Math.max(
                                brand.left - own.right,
                                brand.top - own.bottom,
                            ),
                        };
                    });
                    assert.equal(ring.visible, true);
                    assert.ok(
                        ring.reach <= ring.gap,
                        `reaches ${ring.reach}px into a ${ring.gap}px gap`,
                    );
                    if (expanded) await page.keyboard.press('Control+b');
                }
                await page.keyboard.press('Control+b');
                await expectExpanded(page, true);
            });

            await t.test('Ctrl+B toggles it, but not in a field', async () => {
                await page.goto(base);
                await link(page, 'Library').focus();
                await page.keyboard.press('Control+b');
                await expectExpanded(page, false);
                await page.keyboard.press('Control+b');
                await expectExpanded(page, true);

                await page.goto(`${base}/search`);
                const field = page.locator('main input').first();
                await field.focus();
                await page.keyboard.press('Control+b');
                // The next press is outside the field: had the first one
                // counted too, the sidebar would be expanded again.
                await link(page, 'Search').focus();
                await page.keyboard.press('Control+b');
                await expectExpanded(page, false);
            });

            await t.test('it stays collapsed across pages', async () => {
                await link(page, 'Wishlist').click();
                await page.waitForURL(`${base}/wishlist`);
                await expectExpanded(page, false);
                await page.reload();
                await expectExpanded(page, false);
                assert.equal(await settledWidth(page), collapsedWidth);
            });

            await t.test('the server renders the remembered form', async () => {
                const browser = page.context().browser();
                assert.ok(browser);
                const context = await browser.newContext({
                    javaScriptEnabled: false,
                    viewport: { width: 1280, height: 900 },
                    storageState: await page.context().storageState(),
                });
                try {
                    const plain = await context.newPage();
                    await plain.goto(base);
                    await expectExpanded(plain, false);
                    const [box] = await readBoxes(sidebar(plain));
                    assert.equal(box?.width, collapsedWidth);

                    await context.clearCookies();
                    await plain.goto(base);
                    await expectExpanded(plain, true);
                    const [first] = await readBoxes(sidebar(plain));
                    assert.equal(first?.width, expandedWidth);
                } finally {
                    await context.close();
                }
            });

            await t.test('it starts at the tablet width', async () => {
                await page.goto(base);
                await expectExpanded(page, false);
                await page.setViewportSize({ width: 768, height: 900 });
                await toggle(page).waitFor();
                assert.equal(await fitsWindow(page), true);

                await page.setViewportSize({ width: 767, height: 900 });
                await toggle(page).waitFor({ state: 'hidden' });
                // Without a sidebar on the page the shortcut does nothing.
                await page.keyboard.press('Control+b');
                await link(page, 'Wishlist').click();
                await page.waitForURL(`${base}/wishlist`);
                assert.equal(await fitsWindow(page), true);
                await page.setViewportSize({ width: 768, height: 900 });
                await expectExpanded(page, false);
            });
        }),
);

test(
    'the collapsed sidebar names its icons in tooltips and keeps the counts',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('sidebar-tooltips', async (base, page) => {
            await page.setViewportSize({ width: 1280, height: 900 });
            const tooltip = page.locator('[data-slot="tooltip"]');

            await t.test('counts sit under the icons', async () => {
                await page.goto(base);
                await toggle(page).click();
                await expectExpanded(page, false);
                await settledWidth(page);
                const library = link(page, 'Library');
                const count = library.locator('[data-slot="navigation-count"]');
                await library.getByText(/^\d+$/u).waitFor();
                const [icon, number, item, button] = await readBoxes(
                    library.locator('[data-slot="collection-icon"]'),
                    count,
                    library,
                    toggle(page),
                );
                assert.ok(icon && number && item && button);
                assert.ok(number.y >= icon.y + icon.height);
                const centre = (box: { x: number; width: number }) =>
                    box.x + box.width / 2;
                for (const box of [icon, number, item])
                    assert.ok(Math.abs(centre(box) - centre(button)) < 1);
            });

            await t.test(
                'hover and keyboard focus open a tooltip',
                async () => {
                    const count = await link(page, 'Wishlist')
                        .locator('[data-slot="navigation-count"]')
                        .textContent();
                    await link(page, 'Wishlist').hover();
                    await tooltip.waitFor();
                    assert.equal(
                        await tooltip
                            .innerText()
                            .then((text) =>
                                text.replaceAll(/\s+/gu, ' ').trim(),
                            ),
                        `Wishlist ${count} albums`,
                    );
                    await page.mouse.move(900, 600);
                    await tooltip.waitFor({ state: 'detached' });

                    await link(page, 'Wishlist').focus();
                    await page.keyboard.press('Tab');
                    await tooltip
                        .getByText('Search', { exact: true })
                        .waitFor();
                    await page.keyboard.press('Escape');
                    await tooltip.waitFor({ state: 'detached' });
                },
            );

            await t.test('the expanded form has no tooltips', async () => {
                await toggle(page).click();
                await expectExpanded(page, true);
                await link(page, 'Library').hover();
                await link(page, 'Library').focus();
                await page.keyboard.press('Tab');
                await nextFrames(page);
                assert.equal(await tooltip.count(), 0);
            });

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
                await toggle(page).click();
                await expectExpanded(page, false);

                const library = link(page, 'Library');
                assert.equal(await library.getAttribute('aria-busy'), 'true');
                await library.locator('[data-slot="skeleton"]').waitFor();
                await link(page, 'Wishlist').getByText('—').waitFor();
                await link(page, 'Wishlist').hover();
                await tooltip.getByText('Count unavailable').waitFor();

                const [loading] = await readBoxes(library.locator('svg'));
                release();
                await library.getByText(/^\d+$/u).waitFor();
                assert.equal(await library.getAttribute('aria-busy'), null);
                const [loaded] = await readBoxes(library.locator('svg'));
                assert.deepEqual(loaded, loading, 'the icon does not move');
            });

            await t.test('every control is reachable when short', async () => {
                await page.setViewportSize({ width: 768, height: 240 });
                await link(page, 'Search').focus();
                const inside = await readUntil(
                    () =>
                        link(page, 'Search').evaluate((element) => {
                            const { top, bottom } =
                                element.getBoundingClientRect();
                            return top >= 0 && bottom <= innerHeight;
                        }),
                    Boolean,
                );
                assert.equal(inside, true);
            });
        }),
);
