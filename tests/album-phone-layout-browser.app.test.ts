import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { formatTabs } from './support/format-tabs.ts';
import { readUntil } from './support/read-until.ts';

// A demo Library Album whose Releases fall into three Editions.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const longName =
    'Expanded 30th anniversary remastered collector’s edition with bonus tracks and Donaudampfschifffahrtsgesellschaft';

/** Gives the Album one long Edition name, and the Standard edition 124 Releases. */
async function longNamesAndCounts(page: Page) {
    await page.route('**/api/releases/*/artwork*', (route) =>
        route.fulfill({ status: 404 }),
    );
    await page.route(
        `**/api/albums/${noJacketRequired}/editions`,
        async (route) => {
            const response = await route.fetch();
            const body = (await response.json()) as {
                editions: { name: string }[];
            };
            for (const edition of body.editions)
                if (edition.name.startsWith('Expanded'))
                    edition.name = longName;
            await route.fulfill({ response, json: body });
        },
    );
    await page.route(
        `**/api/albums/${noJacketRequired}/releases*`,
        async (route) => {
            const response = await route.fetch();
            const body = (await response.json()) as {
                releases: { title: string }[];
            };
            const template = body.releases[0];
            const offset = new URL(route.request().url()).searchParams.get(
                'offset',
            );
            if (template && offset === '0')
                body.releases.push(
                    ...Array.from({ length: 120 }, (_, index) => ({
                        ...template,
                        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
                        title: `Extra pressing ${index}`,
                    })),
                );
            await route.fulfill({ response, json: body });
        },
    );
}

test(
    'on phones the Edition panels keep the page inset and their headers one layout',
    { timeout: 180_000 },
    () =>
        withDemoApp('album-phone-layout', async (base, page) => {
            await longNamesAndCounts(page);
            for (const width of [390, 320]) {
                await page.setViewportSize({ width, height: 800 });
                await page.goto(`${base}/albums/${noJacketRequired}`);
                const releases = page.getByRole('region', {
                    name: 'Releases',
                    exact: true,
                });
                await releases
                    .getByRole('heading', { level: 3, name: longName })
                    .waitFor();
                await releases.getByText('Extra pressing 119').waitFor();
                const { inset, groups, overflow } = await releases.evaluate(
                    (region) => {
                        const edges = ({
                            left,
                            right,
                            top,
                            bottom,
                        }: DOMRect) => ({
                            left,
                            right,
                            top,
                            bottom,
                        });
                        const box = (element: Element | null) =>
                            edges(element!.getBoundingClientRect());
                        /** The box of each line of an element's text. */
                        const lines = (node: Node) => {
                            const range = document.createRange();
                            range.selectNodeContents(node);
                            return new Set(
                                [...range.getClientRects()]
                                    .filter(({ width }) => width > 0)
                                    .map(({ top }) => Math.round(top)),
                            ).size;
                        };
                        return {
                            inset: box(
                                region.querySelector('.release-list-controls'),
                            ),
                            overflow:
                                document.documentElement.scrollWidth -
                                document.documentElement.clientWidth,
                            groups: [
                                ...region.querySelectorAll('.release-group'),
                            ].map((group) => {
                                const name = group.querySelector('h3 button')!;
                                const text = [...name.childNodes].find(
                                    (node) => node.nodeType === Node.TEXT_NODE,
                                )!;
                                const range = document.createRange();
                                range.selectNodeContents(text);
                                const count = group.querySelector(
                                    '[data-slot="release-count"]',
                                )!;
                                return {
                                    name: name.textContent,
                                    count: count.textContent,
                                    countLines: lines(count),
                                    panel: box(group),
                                    firstLine: edges(
                                        range.getClientRects()[0]!,
                                    ),
                                    nameBox: box(name),
                                    countBox: box(count),
                                    factsBox: box(
                                        group.querySelector(
                                            '[data-slot="release-group-facts"]',
                                        ),
                                    ),
                                };
                            }),
                        };
                    },
                );
                assert.equal(overflow, 0, `${width}px: the page scrolls`);
                assert.equal(groups.length, 3);
                assert.ok(groups.some(({ count }) => count === '124 Releases'));
                for (const group of groups) {
                    const at = `${width}px, ${group.name}`;
                    const near = (a: number, b: number, what: string) =>
                        assert.ok(
                            Math.abs(a - b) < 1.5,
                            `${at}: ${what} ${a} and ${b}`,
                        );
                    near(group.panel.left, inset.left, 'left edge');
                    near(group.panel.right, inset.right, 'right edge');
                    // The count is one line at the right of the name's first
                    // line, and the other facts are below the name.
                    assert.equal(group.countLines, 1, at);
                    const middle = (box: { top: number; bottom: number }) =>
                        (box.top + box.bottom) / 2;
                    near(
                        middle(group.countBox),
                        middle(group.firstLine),
                        'count and name line',
                    );
                    assert.ok(group.nameBox.right <= group.countBox.left, at);
                    assert.ok(group.countBox.right <= group.panel.right, at);
                    assert.ok(
                        group.panel.right - group.countBox.right < 24,
                        at,
                    );
                    assert.ok(group.factsBox.top >= group.nameBox.bottom, at);
                }
            }
        }),
);

test(
    'the format tabs fade on the sides that hide more tabs, and every tab is reachable',
    { timeout: 180_000 },
    () =>
        withDemoApp('album-phone-layout', async (base, page) => {
            await longNamesAndCounts(page);
            await page.setViewportSize({ width: 390, height: 800 });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            const { list, pressChevron, expectShown, tab, clear } =
                formatTabs(releases);
            for (const width of [390, 320]) {
                await page.setViewportSize({ width, height: 800 });
                await tab('All').click();
                await expectShown(
                    { before: false, after: true },
                    `${width}px, at the start`,
                );

                // The arrow keys bring each tab clear of the fades.
                const names = await list.getByRole('tab').allTextContents();
                for (const name of names.slice(1)) {
                    await page.keyboard.press('ArrowRight');
                    assert.equal(
                        await tab(name).getAttribute('aria-selected'),
                        'true',
                    );
                    assert.ok(
                        await readUntil(() => clear(name), Boolean),
                        `${width}px: ${name} is covered`,
                    );
                }
                await expectShown(
                    { before: true, after: false },
                    `${width}px, at the end`,
                );
                await page.keyboard.press('Home');
                await expectShown(
                    { before: false, after: true },
                    `${width}px, back at the start`,
                );

                // In the middle, both sides have more tabs.
                await list.evaluate((element) => {
                    element.scrollLeft =
                        (element.scrollWidth - element.clientWidth) / 2;
                });
                await expectShown(
                    { before: true, after: true },
                    `${width}px, in the middle`,
                );

                // A mouse user has no scrollbar, so the chevrons scroll too.
                await pressChevron('after');
                await expectShown(
                    { before: true, after: false },
                    `${width}px, after the chevron`,
                );
                await pressChevron('before');
                await expectShown(
                    { before: false, after: true },
                    `${width}px, before the chevron`,
                );
            }
            // The chevrons are not keyboard stops: Tab leaves the tabs.
            await tab('All').focus();
            await page.keyboard.press('Shift+Tab');
            assert.equal(
                await page.evaluate(
                    () =>
                        document.activeElement?.closest(
                            '[data-slot="segmented-tabs-frame"]',
                        ) === null,
                ),
                true,
            );

            await page.setViewportSize({ width: 1280, height: 800 });
            await expectShown({ before: false, after: false }, '1280px');
        }),
);

test(
    'on phones the Release actions menu stays beside the first line of the title',
    { timeout: 180_000 },
    () =>
        withDemoApp('album-phone-layout', async (base, page) => {
            const titles = [
                'Ten',
                'THIS MUSIC MAY CONTAIN HOPE.',
                'THIS MUSIC MAY CONTAIN HOPE. (Extended Anniversary Edition with Bonus Remixes)',
                'Donaudampfschifffahrtsgesellschaftskapitänsmütze',
            ];
            await page.route('**/api/releases/*/artwork*', (route) =>
                route.fulfill({ status: 404 }),
            );
            await page.route(
                `**/api/albums/${noJacketRequired}/releases*`,
                async (route) => {
                    const response = await route.fetch();
                    const body = (await response.json()) as {
                        releases: { title: string }[];
                    };
                    for (const [index, title] of titles.entries()) {
                        const release = body.releases[index];
                        if (release) release.title = title;
                    }
                    await route.fulfill({ response, json: body });
                },
            );
            for (const [width, room] of [
                [390, 155],
                [320, 85],
            ] as const) {
                await page.setViewportSize({ width, height: 844 });
                await page.goto(`${base}/albums/${noJacketRequired}`);
                for (const title of titles) {
                    const row = page
                        .getByRole('region', { name: 'Releases', exact: true })
                        .getByRole('listitem')
                        .filter({
                            has: page.getByRole('heading', {
                                name: title,
                                exact: true,
                            }),
                        });
                    await row.waitFor();
                    const box = await row.evaluate((element) => {
                        const heading = element.querySelector('h4')!;
                        const text = document.createRange();
                        text.selectNodeContents(heading);
                        const line = text.getClientRects()[0]!;
                        const menu = element
                            .querySelector(
                                'button[aria-label^="Release actions"]',
                            )!
                            .getBoundingClientRect();
                        const style = getComputedStyle(element);
                        return {
                            titleWidth: heading.getBoundingClientRect().width,
                            titleRight: heading.getBoundingClientRect().right,
                            lineMiddle: line.top + line.height / 2,
                            menuMiddle: menu.top + menu.height / 2,
                            menuLeft: menu.left,
                            menuRight: menu.right,
                            contentRight:
                                element.getBoundingClientRect().right -
                                Number.parseFloat(style.paddingRight),
                        };
                    });
                    const where = `${title} at ${width}: ${JSON.stringify(box)}`;
                    assert.ok(
                        Math.abs(box.menuMiddle - box.lineMiddle) <= 3,
                        where,
                    );
                    assert.ok(box.titleRight <= box.menuLeft, where);
                    assert.ok(
                        Math.abs(box.menuRight - box.contentRight) <= 1,
                        where,
                    );
                    assert.ok(box.titleWidth >= room, where);
                }
            }
        }),
);
