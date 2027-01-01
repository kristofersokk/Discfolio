import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page, Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { editionHeart, wishPopover } from './support/edition-heart.ts';
import { heldRequests } from './support/held-requests.ts';

// No Jacket Required, of which the demo owns one CD of the Expanded edition.
const albumId = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const title = 'No Jacket Required';
const expanded = 'Expanded edition (+1 track)';
const standard = 'Standard edition';
// The 1985 US CD of the Expanded edition, and an LP of the Standard edition.
const cdDate = '1985-04-17';
const vinylDate = '1985';

const album = `**/api/albums/${albumId}`;
const unreachable = (route: Route) => route.abort();
const unexpected = (route: Route) => route.fulfill({ json: { odd: true } });

const releaseRow = (page: Page, date: string) =>
    page
        .getByRole('region', { name: 'Releases', exact: true })
        .getByRole('listitem')
        .filter({ has: page.locator(`time[datetime="${date}"]`) });
const errorToast = (page: Page, text: string) =>
    page
        .locator('[data-toast-kind="error"]')
        .filter({ hasText: `Error: ${text}` });

/** Waits for the error, and checks that its text, above a Retry, is this. */
async function says(alert: Locator, message: string) {
    await alert.waitFor();
    assert.equal((await alert.innerText()).split('\n')[0]?.trim(), message);
}

/** Ends every mock, and answers covers and searches with nothing to show. */
async function resetRoutes(page: Page) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/artwork*', (route) => route.fulfill({ status: 404 }));
    await page.route('**/api/*/search?*', (route) =>
        route.fulfill({
            json: route.request().url().includes('/artists/')
                ? { artists: [], nextOffset: null }
                : { albums: [], nextOffset: null },
        }),
    );
}

test(
    'a page that cannot load says in a sentence what failed, and retries',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('failed-loads', async (base, page) => {
            page.setDefaultTimeout(10_000);
            const albumPath = `/albums/${albumId}`;
            const main = page.getByRole('main');
            for (const { name, url, path, fail, message, retry, loaded } of [
                {
                    name: 'the Library, unreachable',
                    url: '**/api/library',
                    path: '/',
                    fail: unreachable,
                    message: 'Library could not be loaded. Please retry.',
                    loaded: main.getByRole('link', { name: title }),
                },
                {
                    name: 'the Library, in an unexpected form',
                    url: '**/api/library',
                    path: '/',
                    fail: unexpected,
                    message: 'Library returned invalid entries. Please retry.',
                    loaded: main.getByRole('link', { name: title }),
                },
                {
                    name: 'the Wishlist, unreachable',
                    url: '**/api/wishlist',
                    path: '/wishlist',
                    fail: unreachable,
                    message: 'Wishlist could not be loaded. Please retry.',
                    loaded: main.getByRole('listitem'),
                },
                {
                    name: 'the artist search, unreachable',
                    url: '**/api/artists/search?*',
                    path: '/search?q=abc',
                    fail: unreachable,
                    message: 'The catalog request failed. Please retry.',
                    retry: 'Retry artist search',
                    loaded: page.getByText('No artists found'),
                },
                {
                    name: 'the album search, unreachable',
                    url: '**/api/albums/search?*',
                    path: '/search?q=abc',
                    fail: unreachable,
                    message: 'The catalog request failed. Please retry.',
                    retry: 'Retry album search',
                    loaded: page.getByText('No albums found'),
                },
                {
                    name: 'the Album, unreachable',
                    url: `${album}/editions`,
                    path: albumPath,
                    fail: unreachable,
                    message: 'The album could not be loaded. Please retry.',
                    loaded: editionHeart(page, standard, false),
                },
                {
                    name: 'the Album, in an unexpected form',
                    url: `${album}/editions`,
                    path: albumPath,
                    fail: unexpected,
                    message: 'The album could not be loaded. Please retry.',
                    loaded: editionHeart(page, standard, false),
                },
                {
                    name: 'the Editions, unreachable',
                    url: `${album}/selections`,
                    path: albumPath,
                    fail: unreachable,
                    message: 'Editions could not be loaded. Please retry.',
                    loaded: editionHeart(page, standard, false),
                },
                {
                    name: 'the Releases, unreachable',
                    url: `${album}/releases?*`,
                    path: albumPath,
                    fail: unreachable,
                    message:
                        'Catalog releases could not be loaded. Please retry.',
                    loaded: releaseRow(page, cdDate),
                },
            ] as {
                name: string;
                url: string;
                path: string;
                fail: (route: Route) => Promise<void>;
                message: string;
                retry?: string;
                loaded: Locator;
            }[])
                await t.test(name, async () => {
                    await resetRoutes(page);
                    let failing = true;
                    await page.route(url, (route) =>
                        failing ? fail(route) : route.fallback(),
                    );
                    await page.goto(`${base}${path}`);
                    const alert = main.getByRole('alert');
                    const button = main.getByRole('button', {
                        name: retry ?? 'Retry',
                        exact: true,
                    });
                    await button.waitFor();
                    assert.deepEqual(
                        (await alert.allInnerTexts()).map(
                            (text) => text.split('\n')[0],
                        ),
                        [message],
                    );
                    // So does a Retry that fails too.
                    const again = page.waitForRequest(url);
                    await button.click();
                    await again;
                    await alert.getByText(message, { exact: true }).waitFor();
                    failing = false;
                    await button.click();
                    await loaded.first().waitFor();
                    await alert.waitFor({ state: 'detached' });
                });

            await t.test('a load that the page cancelled', async () => {
                const requests = heldRequests();
                await resetRoutes(page);
                await page.route(`${album}/releases?*`, async (route) => {
                    await requests.hold();
                    await route.abort().catch(() => {});
                });
                await page.goto(`${base}${albumPath}`);
                await requests.held();
                await page
                    .getByRole('link', { name: /^Wishlist/u })
                    .first()
                    .click();
                await page.getByRole('heading', { name: 'Wishlist' }).waitFor();
                await main.getByRole('listitem').first().waitFor();
                requests.releaseAll();
                assert.equal(await main.getByRole('alert').count(), 0);
                assert.equal(
                    await page.locator('[data-toast-kind="error"]').count(),
                    0,
                );
            });
        }),
);

test(
    'an action on the Album page that fails says in a sentence what failed',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('failed-actions', async (base, page) => {
            page.setDefaultTimeout(10_000);
            const selections = `${album}/selections`;
            /** Fails the requests of one method, as `fail` does. */
            const failing = async (
                url: string,
                method: string,
                fail: (route: Route) => Promise<void>,
            ) => {
                await resetRoutes(page);
                await page.route(url, (route) =>
                    route.request().method() === method
                        ? fail(route)
                        : route.fallback(),
                );
            };
            const open = async () => {
                await resetRoutes(page);
                await page.goto(`${base}/albums/${albumId}`);
                await releaseRow(page, cdDate).waitFor();
                await editionHeart(page, standard, false).waitFor();
            };
            const menuItem = async (button: string, item: string | RegExp) => {
                await page
                    .getByRole('button', { name: button, exact: true })
                    .click();
                await page.getByRole('menuitem', { name: item }).click();
            };
            await t.test('adding a Copy from a Release row', async () => {
                await open();
                const message = `${title} could not be added to Library. Please retry.`;
                await failing(selections, 'PATCH', unreachable);
                const row = releaseRow(page, vinylDate);
                await row
                    .getByRole('button', { name: 'Add to Library' })
                    .click();
                await says(row.getByRole('alert'), message);
                await errorToast(page, message).waitFor();
            });

            await t.test('saving a wish', async () => {
                await open();
                await failing(`${album}/wish`, 'PUT', unreachable);
                await editionHeart(page, standard, false).click();
                const popover = wishPopover(page, false);
                await popover
                    .getByRole('button', { name: 'Add', exact: true })
                    .click();
                await says(
                    popover.getByRole('alert'),
                    `${standard} could not be saved on Wishlist. Please retry.`,
                );
                await page.keyboard.press('Escape');
                await popover.waitFor({ state: 'detached' });
            });

            await t.test('saving the Library dialog', async () => {
                await open();
                await failing(selections, 'PUT', unreachable);
                await menuItem('Album actions', 'Manage Library');
                const dialog = page.getByRole('dialog', {
                    name: 'Library Editions',
                });
                await dialog.getByLabel(standard, { exact: true }).check();
                await dialog
                    .getByRole('group', { name: standard, exact: true })
                    .getByLabel('Vinyl/LP', { exact: true })
                    .first()
                    .check();
                const save = dialog.getByRole('button', {
                    name: 'Save selections',
                });
                await save.click();
                const alert = dialog.getByRole('alert');
                await says(
                    alert,
                    'Selections could not be saved. Please retry.',
                );

                // The server's own words show as they are.
                await failing(selections, 'PUT', (route) =>
                    route.fulfill({
                        status: 503,
                        json: { error: 'The shelf is being dusted.' },
                    }),
                );
                await save.click();
                await alert
                    .getByText('The shelf is being dusted.', { exact: true })
                    .waitFor();
            });

            await t.test('loading the Releases of the dialog', async () => {
                await failing(`${album}/releases?*`, 'GET', unexpected);
                await page.goto(`${base}/albums/${albumId}`);
                await editionHeart(page, standard, false).waitFor();
                await menuItem('Album actions', 'Manage Library');
                const dialog = page.getByRole('dialog', {
                    name: 'Library Editions',
                });
                await dialog.getByLabel(standard, { exact: true }).check();
                const picker = dialog
                    .getByRole('group', { name: standard, exact: true })
                    .locator('details');
                await picker.getByText('Choose exact Releases').click();
                await says(
                    picker.getByRole('alert'),
                    'Releases could not be loaded. Close and reopen to retry.',
                );
            });

            await t.test('refreshing the Album metadata', async () => {
                await open();
                const alert = page.getByRole('main').getByRole('alert');
                await failing(`${album}/refresh`, 'POST', unreachable);
                await menuItem('Album actions', 'Refresh album metadata');
                await says(alert, 'Catalog refresh failed. Please retry.');
            });

            await t.test('going on with a refresh', async () => {
                await open();
                const alert = page.getByRole('main').getByRole('alert');
                let parts = 0;
                await failing(`${album}/refresh`, 'POST', (route) =>
                    parts++ === 0
                        ? route.fulfill({
                              json: {
                                  incomplete: false,
                                  retryable: false,
                                  next: {
                                      phase: 'releases',
                                      incomplete: false,
                                      retryable: false,
                                      offset: 100,
                                      token: '00000000-0000-4000-8000-000000000001',
                                  },
                              },
                          })
                        : route.abort(),
                );
                await menuItem('Album actions', 'Refresh album metadata');
                await says(
                    alert,
                    'Catalog refresh is incomplete. Progress was saved; please retry.',
                );
            });

            for (const [form, fail] of [
                ['unreachable', unreachable],
                ['answered in an unexpected form', unexpected],
            ] as const)
                await t.test(`correcting Editions, ${form}`, async () => {
                    await open();
                    await failing(`${album}/releases/*/edition`, 'PUT', fail);
                    await releaseRow(page, cdDate)
                        .getByRole('button', { name: /^Release actions for/u })
                        .click();
                    await page
                        .getByRole('menuitem', { name: /to another Edition$/u })
                        .click();
                    const move = page.getByRole('dialog', { name: /^Move /u });
                    await move.getByRole('radio', { name: standard }).click();
                    await move
                        .getByRole('button', { name: 'Move Release' })
                        .click();
                    await says(
                        move.getByRole('alert'),
                        'The Release could not be moved. Please retry.',
                    );
                    await move.getByRole('button', { name: 'Cancel' }).click();
                    await move.waitFor({ state: 'detached' });

                    await failing(`${album}/editions/*/name`, 'PUT', fail);
                    await menuItem(`${expanded} actions`, `Rename ${expanded}`);
                    const rename = page.getByRole('dialog', {
                        name: /^Rename /u,
                    });
                    await rename.getByRole('textbox').fill('Another name');
                    await rename
                        .getByRole('button', { name: 'Save name' })
                        .click();
                    await says(
                        rename.getByRole('alert'),
                        'The Edition could not be renamed. Please retry.',
                    );
                    await rename
                        .getByRole('button', { name: 'Cancel' })
                        .click();
                    await rename.waitFor({ state: 'detached' });
                });

            await t.test('removing fulfilled wishes', async () => {
                await open();
                await editionHeart(page, standard, false).click();
                const popover = wishPopover(page, false);
                await popover
                    .getByRole('button', { name: 'Add', exact: true })
                    .click();
                await popover.waitFor({ state: 'detached' });
                await releaseRow(page, vinylDate)
                    .getByRole('button', { name: 'Add to Library' })
                    .click();
                const button = page.getByRole('button', {
                    name: 'Remove from Wishlist',
                    exact: true,
                });
                const offer = page
                    .locator('[data-toast-kind="success"]')
                    .filter({ has: button });
                // The wish is removed, but the answer is lost.
                await failing(`${album}/wish`, 'DELETE', async (route) => {
                    await route.fetch();
                    await route.abort();
                });
                await button.click();
                await says(
                    offer.getByRole('alert'),
                    'Removal from Wishlist failed. Please retry.',
                );
                await resetRoutes(page);
                await button.click();
                await offer.waitFor({ state: 'detached' });
                await editionHeart(page, standard, false).waitFor();
            });

            await t.test('removing the Album from the Library', async () => {
                await open();
                await failing(selections, 'DELETE', unreachable);
                await page
                    .getByRole('button', {
                        name: 'In Library: remove Album',
                        exact: true,
                    })
                    .click();
                await page
                    .getByRole('alertdialog')
                    .getByRole('button', { name: /^Remove/u })
                    .click();
                await says(
                    page.getByRole('main').getByRole('alert'),
                    'Removal failed. Please retry.',
                );
            });
        }),
);
