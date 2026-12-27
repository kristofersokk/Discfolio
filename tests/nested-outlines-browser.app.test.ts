import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { readUntil } from './support/read-until.ts';

// A demo Library Album with three Editions and Releases of unknown Format.
const album = 'e6c09cdc-f128-4c56-a00e-a1a1872947fb';

/**
 * The outlined elements inside another outlined element, by their text or
 * class. Fields, checkboxes, radios and chips (list items) are exempt.
 */
function nestedOutlines(page: Page) {
    return page.evaluate(() => {
        const clear = (color: string) =>
            color === 'transparent' || /[,/]\s*0\)$/u.test(color);
        const outlined = (element: Element) => {
            const style = getComputedStyle(element);
            return (
                element.getClientRects().length > 0 &&
                (['top', 'right', 'bottom', 'left'] as const).every(
                    (side) =>
                        parseFloat(
                            style.getPropertyValue(`border-${side}-width`),
                        ) > 0 &&
                        !clear(style.getPropertyValue(`border-${side}-color`)),
                )
            );
        };
        return [...document.body.querySelectorAll('*')]
            .filter(
                (element) =>
                    !element.matches('input, select, textarea, li') &&
                    element.getAttribute('role') !== 'radio' &&
                    outlined(element),
            )
            .filter((element) => {
                let parent = element.parentElement;
                while (parent && !outlined(parent))
                    parent = parent.parentElement;
                return parent !== null;
            })
            .map(
                (element) =>
                    element.getAttribute('aria-label') ||
                    element.textContent ||
                    element.className,
            );
    });
}

async function assertNoNestedOutlines(page: Page, where: string) {
    assert.deepEqual(
        // A button's colours may still be in transition.
        await readUntil(
            () => nestedOutlines(page),
            (found) => found.length === 0,
        ),
        [],
        where,
    );
}

test(
    'no outlined element sits inside an outlined card, panel, dialog, empty state or toast',
    { timeout: 180_000 },
    () =>
        withDemoApp('nested-outlines', async (base, page) => {
            await page.route('**/artwork*', (route) =>
                route.fulfill({ status: 404 }),
            );
            for (const path of ['/', '/wishlist']) {
                await page.goto(`${base}${path}`);
                await page
                    .locator('.collection-card')
                    .getByRole('img', { name: 'Album cover missing' })
                    .first()
                    .waitFor();
                await assertNoNestedOutlines(page, path);
                await page.goto(`${base}${path}?q=zzzz`);
                await page
                    .getByRole('button', { name: 'Clear filters' })
                    .waitFor();
                await assertNoNestedOutlines(page, `${path}, no match`);
            }

            // Failed exact covers show their own Retry button in the dialog.
            await page.route('**/api/releases/*/artwork*', (route) =>
                route.fulfill({ status: 500 }),
            );
            await page.goto(`${base}/albums/${album}`);
            await page.getByRole('heading', { level: 4 }).first().waitFor();
            await assertNoNestedOutlines(page, 'Album page');

            // A missing cover is told apart from its card by its fill.
            const [cover, pageColour] = await page
                .getByRole('article')
                .first()
                .evaluate((element) => {
                    const missing = element.querySelector(
                        '[data-slot="missing-image"]',
                    );
                    if (!missing) throw new Error('No missing cover.');
                    const probe = document.createElement('div');
                    probe.style.color = 'var(--color-background)';
                    element.append(probe);
                    const expected = getComputedStyle(probe).color;
                    probe.remove();
                    return [
                        getComputedStyle(missing).backgroundColor,
                        expected,
                    ];
                });
            assert.equal(
                cover,
                pageColour,
                'a missing cover has the page colour',
            );

            const openFromMenu = async (
                menu: string | RegExp,
                item: string | RegExp,
            ) => {
                await page.getByRole('button', { name: menu }).first().click();
                await page.getByRole('menuitem', { name: item }).click();
                await page.getByRole('dialog').waitFor();
            };
            const close = async (name: string) => {
                await page
                    .getByRole('dialog')
                    .getByRole('button', { name, exact: true })
                    .click();
                await page.getByRole('dialog').waitFor({ state: 'detached' });
            };

            await openFromMenu('Album actions', 'View metadata');
            await assertNoNestedOutlines(page, 'metadata dialog');
            await close('Close');

            await openFromMenu(/^Release actions for/u, /another Edition/u);
            await assertNoNestedOutlines(page, 'Move dialog');
            await close('Cancel');

            await openFromMenu('Album actions', 'Manage Library');
            const dialog = page.getByRole('dialog');
            await dialog.locator('.edition-switch').first().click();
            await dialog.locator('summary').first().click();
            await dialog
                .getByRole('button', { name: 'Retry artwork' })
                .first()
                .waitFor();
            await assertNoNestedOutlines(page, 'collection dialog');

            await page.route('**/api/library/**', (route) =>
                route.request().method() === 'GET'
                    ? route.continue()
                    : route.fulfill({
                          status: 500,
                          json: { message: 'Could not save.' },
                      }),
            );
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await page
                .getByRole('button', { name: 'Dismiss notification' })
                .first()
                .waitFor();
            await assertNoNestedOutlines(page, 'toast');
        }),
);
