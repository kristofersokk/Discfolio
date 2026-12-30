import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { fitsWindow } from './support/fits-window.ts';
import { heldRequests } from './support/held-requests.ts';

// "No Jacket Required", a demo Library Album.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const largeText = 'html { font-size: 32px }';

/** The Album panel's boxes, and the words of its title that break. */
async function readPanel(page: Page) {
    // A new width or text size may move the sidebar, and the panel with it.
    await page.evaluate(async () => {
        document.body.getBoundingClientRect();
        await Promise.allSettled(
            document
                .getAnimations()
                .filter((animation) => animation instanceof CSSTransition)
                .map((animation) => animation.finished),
        );
    });
    return page.locator('.album-hero').evaluate((panel) => {
        const box = (element: Element) => {
            const { left, right, top, bottom } =
                element.getBoundingClientRect();
            return { left, right, top, bottom };
        };
        const title = panel.querySelector('h1');
        const text = title?.firstChild;
        const broken = [...(text?.textContent ?? '').matchAll(/\S+/gu)]
            .filter(({ 0: word, index }) => {
                const range = document.createRange();
                range.setStart(text!, index);
                range.setEnd(text!, index + word.length);
                return range.getClientRects().length > 1;
            })
            .map(([word]) => word);
        const cover = box(panel.querySelector('.album-art')!);
        const content = box(panel.querySelector('.album-hero-content')!);
        return {
            layout:
                content.top >= cover.bottom
                    ? 'stacked'
                    : content.left >= cover.right
                      ? 'side by side'
                      : 'overlapping',
            broken,
            panel: box(panel),
            cover,
            contentLeft: content.left,
            buttons: [...panel.querySelectorAll('button')].map(box),
        };
    });
}

function assertButtonsInside(
    { panel, buttons }: Awaited<ReturnType<typeof readPanel>>,
    where: string,
) {
    // The two list buttons and the menu, and the Retry of a failed cover.
    assert.ok(buttons.length >= 3, where);
    for (const button of buttons)
        assert.ok(
            button.left >= panel.left &&
                button.right <= panel.right &&
                button.bottom <= panel.bottom,
            `${where}: ${JSON.stringify({ panel, button })}`,
        );
}

test(
    'the Album panel and its Skeleton follow the room they have',
    { timeout: 180_000 },
    () =>
        withDemoApp('album-panel-layout', async (base, page) => {
            const album = heldRequests();
            let held = true;
            // The panel loads with the Album's Editions.
            await page.route(
                `**/api/albums/${noJacketRequired}/editions`,
                async (route) => {
                    if (held) await album.hold();
                    await route.continue();
                },
            );
            // From 768 on the expanded sidebar takes a part of the window.
            const layouts = [
                [1280, 'side by side'],
                [1024, 'side by side'],
                [768, 'stacked'],
                [760, 'side by side'],
                [390, 'stacked'],
                [320, 'stacked'],
            ] as const;
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            await album.held();
            await page.locator('.album-hero[aria-busy="true"]').waitFor();
            const skeletons = new Map<number, object>();
            for (const [width, layout] of layouts) {
                await page.setViewportSize({ width, height: 900 });
                const read = await readPanel(page);
                assert.equal(read.layout, layout, `Skeleton at ${width}`);
                skeletons.set(width, [read.cover, read.contentLeft]);
            }

            held = false;
            album.releaseAll();
            const title = page.locator('.album-hero h1');
            await title.waitFor();
            await page
                .getByRole('button', { name: /^In Library/u })
                .first()
                .waitFor();
            for (const [width, layout] of layouts) {
                await page.setViewportSize({ width, height: 900 });
                const read = await readPanel(page);
                const where = `${width}: ${JSON.stringify(read)}`;
                assert.equal(read.layout, layout, where);
                assert.deepEqual(read.broken, [], where);
                assertButtonsInside(read, where);
                // Side by side the cover is centred, so its height moves with
                // the title's lines.
                if (layout === 'stacked')
                    assert.deepEqual(
                        [read.cover, read.contentLeft],
                        skeletons.get(width),
                        where,
                    );
            }

            await page.addStyleTag({ content: largeText });
            for (const width of [1600, 1280, 390, 320]) {
                await page.setViewportSize({ width, height: 900 });
                const read = await readPanel(page);
                const where = `large at ${width}: ${JSON.stringify(read)}`;
                assert.ok(read.panel.right <= width, where);
                // At 320 a long word is wider than the whole panel.
                if (width > 320) assert.deepEqual(read.broken, [], where);
                assert.equal(await fitsWindow(page), true, where);
                assertButtonsInside(read, where);
            }
        }),
);

test(
    'the Search results fit a phone with large text',
    { timeout: 180_000 },
    () =>
        withDemoApp('album-panel-layout', async (base, page) => {
            const albums = heldRequests();
            await page.route('**/api/artists/search*', (route) =>
                route.fulfill({ json: { artists: [], nextOffset: null } }),
            );
            await page.route('**/api/albums/search*', async (route) => {
                await albums.hold();
                await route.fulfill({
                    json: {
                        albums: [
                            {
                                id: noJacketRequired,
                                title: 'No Jacket Required',
                                artist: 'Phil Collins',
                                year: '1985',
                            },
                        ],
                        nextOffset: null,
                    },
                });
            });
            /** The room of the card's text, and whether it is beside the cover. */
            const readCard = (cards: string) =>
                page
                    .locator(`${cards} .album-card`)
                    .last()
                    .evaluate((card) => {
                        const [cover, text] = [...card.children].map(
                            (element) => element.getBoundingClientRect(),
                        );
                        return {
                            beside: text!.left >= cover!.right,
                            below: text!.top >= cover!.bottom,
                            width: text!.width,
                        };
                    });
            const check = async (cards: string) => {
                await page.setViewportSize({ width: 320, height: 900 });
                const normal = await readCard(cards);
                assert.ok(normal.beside, `${cards}: ${JSON.stringify(normal)}`);
                const style = await page.addStyleTag({ content: largeText });
                for (const width of [390, 320]) {
                    await page.setViewportSize({ width, height: 900 });
                    assert.equal(
                        await fitsWindow(page),
                        true,
                        `${cards}: the page scrolls at ${width}`,
                    );
                    const large = await readCard(cards);
                    const where = `${cards} at ${width}: ${JSON.stringify(large)}`;
                    assert.ok(large.below, where);
                    assert.ok(large.width >= 160, where);
                }
                await style.evaluate((element) =>
                    (element as Element).remove(),
                );
            };
            await page.goto(`${base}/search?q=jacket`);
            await albums.held();
            await check('[data-slot="browse-card-skeletons"]');
            albums.releaseAll();
            await page
                .getByRole('list', { name: 'Album results' })
                .getByText('No Jacket Required')
                .waitFor();
            await check('[aria-label="Album results"]');
        }),
);

test(
    'a result card on the Search page has its type after the last word of the name',
    { timeout: 180_000 },
    () =>
        withDemoApp('album-panel-layout', async (base, page) => {
            const names = [
                'Full Circle',
                'THIS MUSIC MAY CONTAIN HOPE. (Extended Anniversary Edition with Bonus Remixes)',
                'Donaudampfschifffahrtsgesellschaftskapitänsmütze',
            ];
            const searches = heldRequests();
            await page.route('**/api/artists/search*', async (route) => {
                await searches.hold();
                await route.fulfill({
                    json: {
                        artists: names.map((name, index) => ({
                            id: `00000000-0000-4000-8000-00000000000${index}`,
                            name,
                            disambiguation: null,
                            type: null,
                            country: null,
                        })),
                        nextOffset: null,
                    },
                });
            });
            await page.route('**/api/albums/search*', async (route) => {
                await searches.hold();
                await route.fulfill({
                    json: {
                        albums: names.map((title, index) => ({
                            id: `00000000-0000-4000-8000-00000000001${index}`,
                            title,
                            artist: 'Tom Misch',
                            year: '2018',
                        })),
                        nextOffset: null,
                    },
                });
            });
            await page.goto(`${base}/search?q=circle`);
            await searches.held();
            const skeletons = page.locator(
                '[data-slot="browse-card-skeletons"]',
            );
            await skeletons.nth(1).waitFor();
            for (const kind of [0, 1]) {
                const [title, type] = await skeletons
                    .nth(kind)
                    .locator('.browse-skeleton-heading')
                    .first()
                    .locator('[data-slot="skeleton"]')
                    .evaluateAll((marks) =>
                        marks.map((mark) => {
                            const { left, right, width } =
                                mark.getBoundingClientRect();
                            return { left, right, width };
                        }),
                    );
                assert.ok(title && type);
                assert.ok(title.width > type.width);
                assert.ok(title.right <= type.left);
            }
            searches.releaseAll();

            const artists = page.getByRole('list', { name: 'Artist results' });
            const albums = page.getByRole('list', { name: 'Album results' });
            await artists
                .getByRole('link', { name: 'Full Circle Artist', exact: true })
                .waitFor();
            await albums.getByText('Full Circle').waitFor();
            // The cover, which fails to load here, may put its message first.
            assert.match(
                await albums.getByRole('listitem').first().innerText(),
                /^Full Circle Album$/mu,
            );

            for (const [width, textSize] of [
                [1280, 16],
                [390, 16],
                [320, 16],
                [1280, 32],
                [390, 32],
                [320, 32],
            ] as const) {
                await page.setViewportSize({ width, height: 900 });
                await page.evaluate((size) => {
                    document.documentElement.style.fontSize = `${size}px`;
                }, textSize);
                for (const list of [artists, albums]) {
                    const cards = await list
                        .getByRole('listitem')
                        .evaluateAll((items) =>
                            items.map((item) => {
                                const lines = (element: Element) => {
                                    const range = document.createRange();
                                    range.selectNodeContents(element);
                                    return [...range.getClientRects()].map(
                                        ({ left, right, top, bottom }) => ({
                                            left,
                                            right,
                                            top,
                                            bottom,
                                        }),
                                    );
                                };
                                const card = item.firstElementChild!;
                                return {
                                    right: card.getBoundingClientRect().right,
                                    name: lines(item.querySelector('strong')!),
                                    type: lines(
                                        item.querySelector('.browse-badge')!,
                                    ),
                                };
                            }),
                        );
                    assert.equal(cards.length, names.length);
                    for (const [index, card] of cards.entries()) {
                        const where = `${names[index]} at ${width}, ${textSize}px text: ${JSON.stringify(card)}`;
                        const [type] = card.type;
                        const last = card.name.at(-1)!;
                        assert.equal(card.type.length, 1, where);
                        assert.ok(
                            type!.top >= last.bottom ||
                                (type!.left >= last.right &&
                                    type!.top >= last.top &&
                                    type!.bottom <= last.bottom),
                            where,
                        );
                        assert.ok(type!.right <= card.right, where);
                    }
                }
            }
        }),
);
