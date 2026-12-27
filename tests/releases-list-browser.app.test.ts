import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { assertFilterRow } from './support/filter-row.ts';
import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';

// A demo Library Album whose Releases fall into three Editions.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
// A demo Library Album with a Release that the collector moved.
const gimmeSomeTruth = '565bc302-648b-4f0e-a866-1794d6fa2211';

/** Waits until every row of the Releases list shows its cover. */
async function everyCoverShown(page: Page) {
    await page.waitForFunction(() => {
        const rows = [...document.querySelectorAll('.release-row')];
        return (
            rows.length > 0 &&
            rows.every((row) =>
                row.querySelector('img[alt$="Release front cover"]'),
            )
        );
    });
}

test(
    'the Releases list groups Releases under collapsible Edition headers',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-list-browser', async (base, page) => {
            // No covers: a cover that fails to load adds a Retry button to
            // its Release, which Tab would reach first.
            await page.route('**/api/releases/*/artwork*', (route) =>
                route.fulfill({ status: 404 }),
            );
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            const group = (name: string) =>
                releases.getByRole('region', { name, exact: true });
            const toggle = (name: string) =>
                group(name).getByRole('button', { name, exact: true });
            const rows = (name: string) =>
                group(name)
                    .getByRole('list', { name: `${name} Releases` })
                    .locator(':scope > [role="listitem"]');
            const dates = (rowList: Locator) =>
                rowList
                    .locator('time')
                    .evaluateAll((times) =>
                        times.map((time) => [
                            time.textContent,
                            time.getAttribute('datetime'),
                        ]),
                    );
            const headers = () =>
                releases.getByRole('heading', { level: 3 }).allTextContents();
            /** Waits until the Edition headers are the expected ones. */
            const expectHeaders = async (expected: string[]) => {
                assert.deepEqual(
                    await readUntil(headers, (actual) =>
                        isDeepStrictEqual(actual, expected),
                    ),
                    expected,
                );
            };
            await toggle('Standard edition').waitFor();

            // Edition headers in Edition order, with track count and Formats.
            await expectHeaders([
                'Standard edition',
                'Deluxe edition',
                'Expanded edition (+1 track)',
            ]);
            const standardDetails = await toggle('Standard edition')
                .getAttribute('aria-describedby')
                .then((id) => page.locator(`[id="${id}"]`).innerText());
            assert.match(standardDetails, /10 tracks/u);
            assert.match(standardDetails, /Vinyl\/LP/u);
            assert.match(standardDetails, /4 Releases/u);
            assert.equal(await rows('Standard edition').count(), 4);
            assert.equal(await rows('Deluxe edition').count(), 2);

            // No Edition chip in grouped rows: the header names the Edition.
            assert.equal(await releases.getByText(/^Edition: /u).count(), 0);

            // Dates show the year, or month and year where a year repeats
            // in the group; a year-only date stays a year.
            assert.deepEqual(await dates(rows('Standard edition')), [
                ['2020', '2020-10-09'],
                ['2016', '2016-04-15'],
                ['Jan 1985', '1985-01-25'],
                ['1985', '1985'],
            ]);
            assert.deepEqual(await dates(rows('Deluxe edition')), [
                ['Apr 2016', '2016-04-15'],
                ['Apr 2016', '2016-04-15'],
            ]);

            // A badge that only repeats the Edition name is left out.
            await rows('Standard edition')
                .getByText('limited edition, reissue, remastered, 180g', {
                    exact: true,
                })
                .waitFor();
            assert.equal(
                await group('Deluxe edition')
                    .getByText('deluxe edition', { exact: true })
                    .count(),
                0,
            );

            // The header stays in view while its Releases scroll past.
            assert.equal(
                await toggle('Standard edition').evaluate(
                    (element) =>
                        getComputedStyle(
                            element.closest('.release-group-header')!,
                        ).position,
                ),
                'sticky',
            );

            // Groups collapse and expand with the keyboard, and Tab moves on
            // from the header to the first Release.
            await toggle('Deluxe edition').focus();
            await page.keyboard.press('Enter');
            assert.equal(
                await toggle('Deluxe edition').getAttribute('aria-expanded'),
                'false',
            );
            assert.equal(await rows('Deluxe edition').count(), 0);
            await page.keyboard.press('Space');
            assert.equal(
                await toggle('Deluxe edition').getAttribute('aria-expanded'),
                'true',
            );
            await page.keyboard.press('Tab');
            // The first Release's first control is its Library button.
            assert.equal(
                await page.evaluate(() => document.activeElement?.textContent),
                'Library',
            );
            assert.equal(
                await page.evaluate(
                    () =>
                        document.activeElement?.closest('[role="list"]')
                            ?.ariaLabel,
                ),
                'Deluxe edition Releases',
            );

            // The format selector filters the grouped list.
            const formats = releases.getByRole('tablist', {
                name: 'Release formats',
            });
            await formats.getByRole('tab', { name: 'CD', exact: true }).click();
            await expectHeaders([
                'Deluxe edition',
                'Expanded edition (+1 track)',
            ]);
            // Search and sort work with it.
            await assertFilterRow(releases, {
                label: 'Filter Releases',
                placeholder: 'Title, country, or date',
            });
            const search = releases.getByRole('searchbox', {
                name: 'Filter Releases',
            });
            await search.fill('1985');
            await expectHeaders(['Expanded edition (+1 track)']);
            await search.fill('');
            await releases
                .getByRole('combobox', { name: 'Sort by' })
                .selectOption('title');
            await expectHeaders([
                'Deluxe edition',
                'Expanded edition (+1 track)',
            ]);

            // An empty result names the filter that hid everything.
            await formats
                .getByRole('tab', { name: 'Cassette', exact: true })
                .click();
            await releases
                .getByRole('status')
                .filter({ hasText: 'No Cassette Releases.' })
                .waitFor();
            await formats
                .getByRole('tab', { name: 'All', exact: true })
                .click();
            await search.fill('zzz');
            await releases
                .getByRole('status')
                .filter({ hasText: 'No Releases match “zzz”.' })
                .waitFor();
            await formats.getByRole('tab', { name: 'CD', exact: true }).click();
            await releases
                .getByRole('status')
                .filter({ hasText: 'No CD Releases match “zzz”.' })
                .waitFor();
            await expectHeaders([]);
        }),
);

test(
    'a focused Release is never hidden under its sticky Edition header',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-list-browser', async (base, page) => {
            // A phone, where the header wraps, and a desktop at 200% zoom.
            for (const viewport of [
                { width: 320, height: 568 },
                { width: 640, height: 450 },
            ]) {
                await page.setViewportSize(viewport);
                await page.goto(`${base}/albums/${noJacketRequired}`);
                const group = page
                    .getByRole('region', { name: 'Releases', exact: true })
                    .getByRole('region', {
                        name: 'Standard edition',
                        exact: true,
                    });
                await group.getByRole('listitem').nth(1).waitFor();
                // A failed cover adds a Retry button, which would change the
                // tab order; covers load in view, so settle the first two.
                for (const index of [0, 1]) {
                    const row = group.locator('.release-row').nth(index);
                    await row.scrollIntoViewIfNeeded();
                    await row
                        .locator('img, [role="img"], .release-artwork-error')
                        .first()
                        .waitFor({ state: 'attached' });
                }
                // Focuses the first row's last control and Tabs past it,
                // then scrolls until that control is just under the header
                // and moves focus back to it with Shift+Tab.
                await group.evaluate((section) => {
                    const row =
                        section.querySelector<HTMLElement>(
                            '[role="listitem"]',
                        )!;
                    const target = [
                        ...row.querySelectorAll<HTMLElement>(
                            'a[href], button:not([disabled]), input, [tabindex="0"]',
                        ),
                    ]
                        .filter((element) => element.offsetParent !== null)
                        .at(-1)!;
                    target.dataset.target = 'true';
                    target.focus();
                });
                await page.keyboard.press('Tab');
                const covered = await group.evaluate((section) => {
                    const header = section.querySelector<HTMLElement>(
                        '.release-group-header',
                    )!;
                    const target = section.querySelector<HTMLElement>(
                        '[data-target="true"]',
                    )!;
                    // Brings the group's top to the viewport's, where its
                    // header starts to stick.
                    window.scrollBy(0, section.getBoundingClientRect().top);
                    const bottom = header.getBoundingClientRect().bottom;
                    window.scrollBy(
                        0,
                        target.getBoundingClientRect().bottom - (bottom - 2),
                    );
                    const box = target.getBoundingClientRect();
                    const headerBox = header.getBoundingClientRect();
                    return (
                        box.top >= headerBox.top &&
                        box.bottom <= headerBox.bottom
                    );
                });
                assert.ok(covered, 'the control starts under the header');
                await page.keyboard.press('Shift+Tab');
                const clear = await group.evaluate((section) => {
                    const focused = document.activeElement as HTMLElement;
                    const header = section.querySelector(
                        '.release-group-header',
                    )!;
                    return {
                        target: focused.dataset.target === 'true',
                        gap:
                            focused.getBoundingClientRect().top -
                            header.getBoundingClientRect().bottom,
                    };
                });
                assert.equal(clear.target, true);
                assert.ok(
                    clear.gap >= 0,
                    `${viewport.width}px: the focused control is ${-clear.gap}px under the header`,
                );
            }
        }),
);

test(
    'Release covers are not requested again when the list or picker shows them again',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-list-browser', async (base, page) => {
            const requested: string[] = [];
            const pixel = Buffer.from(
                'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',
                'base64',
            );
            await page.route('**/api/releases/*/artwork*', (route) => {
                requested.push(route.request().url());
                return route.fulfill({
                    status: 200,
                    contentType: 'image/png',
                    body: pixel,
                });
            });
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            const covers = releases.locator('img[alt$="Release front cover"]');
            await covers.first().waitFor();
            await everyCoverShown(page);
            const loaded = await covers.count();
            assert.ok(loaded > 1);
            const before = requested.length;
            assert.ok(before >= loaded);

            // Changing the format rebuilds nothing and fetches nothing.
            const formats = releases.getByRole('tablist', {
                name: 'Release formats',
            });
            await formats.getByRole('tab', { name: 'CD', exact: true }).click();
            await covers.first().waitFor();
            await formats
                .getByRole('tab', { name: 'All', exact: true })
                .click();
            await covers.nth(loaded - 1).waitFor();
            assert.equal(
                await releases.locator('[aria-busy="true"]').count(),
                0,
            );

            // Reopening an exact Release picker shows its covers from the cache.
            await page.getByLabel('Album actions').click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            const dialog = page.getByRole('dialog');
            const standard = dialog.getByRole('group', {
                name: 'Standard edition',
            });
            await standard
                .getByLabel('Standard edition', { exact: true })
                .check();
            const picker = standard.locator('details');
            const summary = standard.getByText('Choose exact Releases', {
                exact: true,
            });
            await summary.click();
            await picker
                .locator('img[alt$="Release front cover"]')
                .first()
                .waitFor();
            await summary.click();
            await summary.click();
            await picker
                .locator('img[alt$="Release front cover"]')
                .first()
                .waitFor();
            // oxlint-disable-next-line discfolio/no-timed-waits -- proves that no cover is requested again
            await page.waitForTimeout(500);
            assert.equal(requested.length, before);
        }),
);

const red = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
    'base64',
);
const blue = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC',
    'base64',
);

/** The bytes behind each matching image's (object) URL, as base64. */
function shownImages(images: Locator) {
    return images.evaluateAll((elements) =>
        Promise.all(
            elements.map(async (element) => {
                const bytes = new Uint8Array(
                    await (
                        await fetch((element as HTMLImageElement).src)
                    ).arrayBuffer(),
                );
                return btoa(String.fromCharCode(...bytes));
            }),
        ),
    );
}

test(
    'a Releases list longer than the old cache keeps every cover when the format changes',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-list-browser', async (base, page) => {
            const requested: string[] = [];
            await page.route('**/api/releases/*/artwork*', (route) => {
                requested.push(route.request().url());
                return route.fulfill({
                    status: 200,
                    contentType: 'image/png',
                    body: red,
                });
            });
            // 100 more vinyl Releases than the demo Album has: more than
            // the 64 entries the cache once held.
            await page.route(
                `**/api/albums/${noJacketRequired}/releases*`,
                async (route) => {
                    const response = await route.fetch();
                    const body = (await response.json()) as {
                        releases: Record<string, unknown>[];
                        nextOffset: number | null;
                    };
                    const offset = new URL(
                        route.request().url(),
                    ).searchParams.get('offset');
                    const template = body.releases[0];
                    if (offset === '0' && template)
                        body.releases.push(
                            ...Array.from({ length: 100 }, (_, index) => ({
                                ...template,
                                id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
                                title: `Extra pressing ${index}`,
                                formats: ['vinyl'],
                            })),
                        );
                    await route.fulfill({ response, json: body });
                },
            );
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            const covers = releases.locator('img[alt$="Release front cover"]');
            await page.getByText('Extra pressing 99').waitFor();
            await everyCoverShown(page);
            const loaded = await covers.count();
            assert.ok(loaded > 64, `${loaded} covers loaded`);
            const before = requested.length;

            const formats = releases.getByRole('tablist', {
                name: 'Release formats',
            });
            await formats.getByRole('tab', { name: 'CD', exact: true }).click();
            await page
                .getByText('Extra pressing 99')
                .waitFor({ state: 'detached' });
            await formats
                .getByRole('tab', { name: 'All', exact: true })
                .click();
            await covers.nth(loaded - 1).waitFor();
            assert.equal(await covers.count(), loaded);
            assert.equal(
                await releases.locator('[aria-busy="true"]').count(),
                0,
            );
            // oxlint-disable-next-line discfolio/no-timed-waits -- proves that no cover is requested again
            await page.waitForTimeout(500);
            assert.equal(requested.length, before);
        }),
);

test(
    'refreshed covers stay refreshed after leaving the Album and coming back',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-list-browser', async (base, page) => {
            let image = red;
            await page.route(
                /\/api\/(releases|albums)\/[^/]+\/artwork/u,
                (route) =>
                    route.fulfill({
                        status: 200,
                        contentType: 'image/png',
                        body: image,
                    }),
            );
            await page.route(`**/api/albums/*/refresh`, (route) =>
                route.fulfill({
                    json: { incomplete: false, retryable: false, next: null },
                }),
            );
            await page.goto(`${base}/albums/${noJacketRequired}`);
            await page.evaluate(() => {
                (window as { sameDocument?: boolean }).sameDocument = true;
            });
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            const covers = releases.locator('img[alt$="Release front cover"]');
            const hero = page.locator('.album-hero .album-art-image').first();
            await covers.first().waitFor();
            await hero.waitFor();
            assert.deepEqual(
                [...new Set(await shownImages(covers.first()))],
                [red.toString('base64')],
            );

            image = blue;
            await page.getByLabel('Album actions').click();
            await page
                .getByRole('menuitem', { name: 'Refresh album metadata' })
                .click();
            await page.getByText('Catalog metadata refreshed.').waitFor();
            const allBlue = async () => {
                const shown = await readUntil(
                    async () => [
                        ...(await shownImages(covers)),
                        ...(await shownImages(hero)),
                    ],
                    (images) =>
                        images.length > 1 &&
                        images.every(
                            (bytes) => bytes === blue.toString('base64'),
                        ),
                    15_000,
                );
                assert.ok(shown.length > 1);
                assert.deepEqual(
                    [...new Set(shown)],
                    [blue.toString('base64')],
                    'every cover is the refreshed one',
                );
            };
            await allBlue();

            // Client-side navigation away and back mounts the page again.
            await page.getByRole('link', { name: 'Back' }).click();
            await page.waitForURL(
                (url) => !url.pathname.startsWith('/albums/'),
            );
            await page.goBack();
            await covers.first().waitFor();
            assert.equal(
                await page.evaluate(
                    () => (window as { sameDocument?: boolean }).sameDocument,
                ),
                true,
            );
            await allBlue();
        }),
);

test(
    'a Release says that the collector moved it to its Edition',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-list-browser', async (base, page) => {
            await page.goto(`${base}/albums/${gimmeSomeTruth}`);
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            const row = (edition: string) =>
                releases
                    .getByRole('region', { name: edition, exact: true })
                    .getByRole('listitem')
                    .filter({ has: page.getByRole('heading', { level: 4 }) });
            const marker = (container: Locator) =>
                container.getByText('Moved here by you', { exact: true });
            const moved = row('Deluxe edition with Blu-ray');
            await moved.waitFor();
            await marker(moved).waitFor();
            assert.equal(await row('Unknown edition').count(), 1);
            assert.equal(await marker(releases).count(), 1);
            const [date, line, chips] = await readBoxes(
                moved.locator('time'),
                marker(moved),
                moved.getByRole('list', { name: 'Release details' }),
            );
            assert.ok(date && line && chips);
            assert.ok(line.y >= date.y + date.height, 'under the date');
            assert.ok(chips.y >= line.y + line.height, 'above the chips');

            // It goes away with the move.
            await moved
                .getByRole('button', { name: /^Release actions for/u })
                .click();
            await page.getByRole('menuitem', { name: /^Undo move/u }).click();
            await row('Unknown edition').nth(1).waitFor();
            await marker(releases).waitFor({ state: 'detached' });
        }),
);
