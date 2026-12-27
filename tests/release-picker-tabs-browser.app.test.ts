import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withDemoApp } from './support/demo-app.ts';
import { formatTabs } from './support/format-tabs.ts';
import { readUntil } from './support/read-until.ts';

// A demo Library Album with three Editions and Releases of unknown Format.
const album = 'e6c09cdc-f128-4c56-a00e-a1a1872947fb';

test(
    'the Release picker tabs in the collection dialog fade where they do not fit, at any window width',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-picker-tabs', async (base, page) => {
            await page.route('**/api/releases/*/artwork*', (route) =>
                route.fulfill({ status: 404 }),
            );
            for (const width of [1280, 390]) {
                await page.setViewportSize({ width, height: 900 });
                await page.goto(`${base}/albums/${album}`);
                // In some fonts bold is much wider than normal, so a tab grows
                // when it is selected. This gives every system such a font.
                await page.addStyleTag({
                    content:
                        '[role="tab"][aria-selected="true"]:last-child { letter-spacing: 1px }',
                });
                await page
                    .getByRole('button', { name: 'Album actions' })
                    .click();
                await page
                    .getByRole('menuitem', { name: 'Manage Library' })
                    .click();
                const dialog = page.getByRole('dialog');
                await dialog.locator('.edition-switch').first().click();
                await dialog.locator('summary').first().click();
                const picker = dialog.locator('.release-picker').first();
                const {
                    list,
                    hidesMore,
                    pressChevron,
                    expectShown,
                    tab,
                    clear,
                } = formatTabs(picker);
                await tab('Unknown').waitFor();
                const at = `${width}px`;
                const assertNoSidewaysScroll = async () =>
                    assert.deepEqual(
                        await dialog.evaluate((popup) => [
                            popup.scrollWidth - popup.clientWidth,
                            popup.scrollLeft,
                            document.documentElement.scrollWidth -
                                document.documentElement.clientWidth,
                        ]),
                        [0, 0, 0],
                        `${at}: the dialog or page scrolls sideways`,
                    );
                await expectShown(
                    { before: false, after: true },
                    `${at}, at the start`,
                );
                assert.equal(
                    await list.evaluate(
                        (element) => getComputedStyle(element).scrollbarWidth,
                    ),
                    'none',
                    `${at}: the fade replaces the scrollbar`,
                );
                await assertNoSidewaysScroll();

                const assertClear = async (name: string) => {
                    assert.equal(
                        await tab(name).getAttribute('aria-selected'),
                        'true',
                    );
                    assert.ok(
                        await readUntil(() => clear(name), Boolean),
                        `${at}: ${name} is covered`,
                    );
                };
                const names = await list.getByRole('tab').allTextContents();
                await tab('All').click();
                // Forwards and back again, so both fades are passed under.
                for (const name of names.slice(1)) {
                    await page.keyboard.press('ArrowRight');
                    await assertClear(name);
                }
                await expectShown(
                    { before: true, after: false },
                    `${at}, at the end`,
                );
                for (const name of names.slice(0, -1).reverse()) {
                    await page.keyboard.press('ArrowLeft');
                    await assertClear(name);
                }
                await page.keyboard.press('End');
                await assertClear(names.at(-1)!);
                await page.keyboard.press('Home');
                await assertClear(names[0]!);
                await expectShown(
                    { before: false, after: true },
                    `${at}, back at the start`,
                );

                // A mouse user has no scrollbar, so the chevrons scroll. One
                // press need not reach the end on a narrow track.
                const pressToEnd = async (
                    side: 'before' | 'after',
                    expected: { before: boolean; after: boolean },
                ) => {
                    for (let press = 0; press < 4; press += 1) {
                        if (!(await hidesMore(side))) break;
                        await pressChevron(side);
                    }
                    await expectShown(expected, `${at}, ${side} chevron`);
                };
                await pressToEnd('after', { before: true, after: false });
                await pressToEnd('before', { before: false, after: true });
                await assertNoSidewaysScroll();
            }
        }),
);
