import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { readBoxes } from './support/read-boxes.ts';

// A demo Library Album with a Release of three countries and a digital one
// with two Discs.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const allCountries = 'United Kingdom, Germany, United States';
const details = 'Official · United Kingdom +2 · 2016';

/** The "+2" that opens the bubble, by the name that screen readers hear. */
const countButton = (scope: Locator) =>
    scope.getByRole('button', {
        name: 'and Germany, United States',
        exact: true,
    });
const bubble = (page: Page) => page.locator('[data-slot="tooltip"]');
const bubbleGone = (page: Page) => bubble(page).waitFor({ state: 'detached' });
/** The row's chips, which stand below the line that the bubble opens over. */
const chipList = (row: Locator) =>
    row.getByRole('list', { name: 'Release details' });
const chips = (row: Locator) =>
    chipList(row).getByRole('listitem').allInnerTexts();

async function openAlbum(page: Page, base: string) {
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    await page.goto(`${base}/albums/${noJacketRequired}`);
    const releases = page.getByRole('region', {
        name: 'Releases',
        exact: true,
    });
    const row = releases
        .locator('.release-row')
        .filter({ hasText: 'United Kingdom' });
    await row.waitFor();
    return { releases, row };
}

async function openLibraryDialog(page: Page) {
    await page.getByRole('button', { name: 'Album actions' }).click();
    await page.getByRole('menuitem', { name: 'Manage Library' }).click();
    return page.getByRole('dialog');
}

/** Chooses an Edition in the Library dialog, and returns its exact Releases. */
async function exactReleases(dialog: Locator, edition: string) {
    const choices = dialog.getByRole('group', { name: edition, exact: true });
    await choices.getByRole('switch', { name: edition }).check();
    await choices.getByText('Choose exact Releases', { exact: true }).click();
    return choices.locator('.release-pick');
}

test(
    'a Release names its country, all of several in a bubble, and no disc count when digital',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-countries', async (base, page) => {
            const { releases, row } = await openAlbum(page, base);
            await row.getByText(details, { exact: true }).waitFor();
            const digital = releases
                .locator('.release-row')
                .filter({ hasText: 'Digital Media' });
            assert.match(
                (await digital.locator('p.muted').allInnerTexts()).join(),
                /^Official · Worldwide · /u,
            );
            assert.deepEqual((await chips(digital)).slice(0, 2), [
                'Digital Media',
                '24 tracks',
            ]);

            // The bubble shows while the count is pointed at, or the bubble
            // itself, and a press does not close it.
            const count = countButton(row);
            assert.equal(await count.innerText(), '+2');
            await count.hover();
            await bubble(page)
                .getByText(allCountries, { exact: true })
                .waitFor();
            await bubble(page).hover();
            await count.hover();
            await count.click();
            await bubble(page)
                .getByText(allCountries, { exact: true })
                .waitFor();
            await row.getByRole('heading').hover();
            await bubbleGone(page);

            // It shows on keyboard focus too, until Escape or the next control.
            await page.keyboard.press('Shift+Tab');
            await page.keyboard.press('Tab');
            await bubble(page)
                .getByText(allCountries, { exact: true })
                .waitFor();
            assert.ok(
                await count.evaluate((node) => node === document.activeElement),
            );
            await page.keyboard.press('Escape');
            await bubbleGone(page);
            await page.keyboard.press('Shift+Tab');
            await page.keyboard.press('Tab');
            await bubble(page).waitFor();
            await page.keyboard.press('Tab');
            await bubbleGone(page);

            // The Library dialog's exact Releases show the same.
            const dialog = await openLibraryDialog(page);
            const pick = (
                await exactReleases(dialog, 'Standard edition')
            ).filter({ hasText: 'United Kingdom' });
            await pick.getByText(details, { exact: true }).waitFor();
            await countButton(pick).hover();
            await bubble(page)
                .getByText(allCountries, { exact: true })
                .waitFor();
            // Escape closes only the bubble, not the dialog.
            await page.keyboard.press('Escape');
            await bubbleGone(page);
            assert.ok(await dialog.isVisible());
            // The choice is named by the whole line, with every country.
            await pick
                .getByRole('checkbox', {
                    name: /Official · United Kingdom and Germany, United States · 2016/u,
                })
                .waitFor();
            const digitalPick = (
                await exactReleases(dialog, 'Deluxe edition')
            ).filter({ hasText: 'Digital Media' });
            assert.deepEqual((await chips(digitalPick)).slice(0, 2), [
                'Digital Media',
                '24 tracks',
            ]);
        }),
);

test(
    'a tap opens the bubble with all countries on a phone, and a tap elsewhere closes it',
    { timeout: 180_000 },
    () =>
        withDemoApp('release-countries-phone', async (base, desktop) => {
            const context = await desktop
                .context()
                .browser()!
                .newContext({
                    hasTouch: true,
                    isMobile: true,
                    viewport: { width: 390, height: 844 },
                });
            const page = await context.newPage();
            const { row } = await openAlbum(page, base);
            const navigation = page.getByRole('navigation', {
                name: 'Main navigation',
            });

            /** Taps the count, and checks the bubble that opens. */
            const opens = async (scope: Locator) => {
                await countButton(scope).tap();
                const text = bubble(page);
                await text.getByText(allCountries, { exact: true }).waitFor();
                const [box, bar] = await readBoxes(text, navigation);
                assert.ok(box && bar);
                assert.ok(box.x >= 0 && box.x + box.width <= 390);
                assert.ok(box.y >= 0 && box.y + box.height <= bar.y);
            };

            // With the count just above the navigation bar.
            await countButton(row).evaluate((node) => {
                const bar = document
                    .querySelector('nav[aria-label="Main navigation"]')!
                    .getBoundingClientRect();
                window.scrollBy(
                    0,
                    node.getBoundingClientRect().bottom - bar.top + 12,
                );
            });
            await opens(row);
            await chipList(row).tap();
            await bubbleGone(page);
            await opens(row);
            await bubble(page).tap();
            assert.equal(await bubble(page).count(), 1);
            await chipList(row).tap();
            await bubbleGone(page);

            // The target is at least 24 by 24 px, more than its text.
            const target = await countButton(row).evaluate((node) => {
                const { x, y, width, height } = node.getBoundingClientRect();
                const hits = (dx: number, dy: number) =>
                    document.elementFromPoint(
                        x + width / 2 + dx,
                        y + height / 2 + dy,
                    ) === node;
                return [hits(-12, 0), hits(12, 0), hits(0, -12), hits(0, 12)];
            });
            assert.deepEqual(target, [true, true, true, true]);

            const dialog = await openLibraryDialog(page);
            const pick = (
                await exactReleases(dialog, 'Standard edition')
            ).filter({ hasText: 'United Kingdom' });
            await countButton(pick).tap();
            await bubble(page)
                .getByText(allCountries, { exact: true })
                .waitFor();
            await bubble(page).tap();
            await chipList(pick).tap();
            await bubbleGone(page);
            assert.ok(await dialog.isVisible());
            assert.equal(await pick.getByRole('checkbox').isChecked(), false);

            // With text enlarged to twice its size it stays on the screen too.
            await page.reload();
            await row.waitFor();
            await page.addStyleTag({ content: 'html { font-size: 32px }' });
            await opens(row);
            await context.close();
        }),
);
