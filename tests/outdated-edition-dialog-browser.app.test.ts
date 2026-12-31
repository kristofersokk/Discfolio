import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright';
import type { editionSelectionsResponseSchema } from '@/library/schemas';
import type { z } from 'zod';
import { question } from './support/confirmation.ts';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';

type Selections = z.infer<typeof editionSelectionsResponseSchema>;

// A demo Library Album whose only Copy names its 1985 European CD.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
// Its 1985 US CD.
const usCd = '0136fad2-4d60-34c2-8fb6-f576cd5f9a18';

async function readSelections(base: string): Promise<Selections> {
    const response = await fetch(
        `${base}/api/albums/${noJacketRequired}/selections`,
    );
    assert.equal(response.status, 200);
    return (await response.json()) as Selections;
}

async function openAlbumMenuItem(page: Page, name: string) {
    await page.getByRole('button', { name: 'Album actions' }).click();
    await page.getByRole('menuitem', { name, exact: true }).click();
}

for (const list of ['Library', 'Wishlist'] as const)
    test(
        `a ${list} dialog open while the Editions change shows the current ones and asks to choose again`,
        { timeout: 180_000 },
        () =>
            withDemoApp('outdated-edition-dialog', async (base, page) => {
                await page.goto(`${base}/albums/${noJacketRequired}`);
                // Opened for one Edition, which may be gone afterwards.
                await page
                    .getByRole('button', { name: 'Deluxe edition actions' })
                    .click();
                await page
                    .getByRole('menuitem', {
                        name: `Edit Deluxe edition ${list} selections and exact Releases`,
                    })
                    .click();
                const dialog = page.getByRole('dialog');
                const edition = (name: string) =>
                    dialog.getByRole('switch', { name, exact: true });
                await edition('Deluxe edition').check();
                await dialog
                    .getByRole('checkbox', { name: 'CD', exact: true })
                    .check();

                // Another tab makes an Edition.
                const made = await fetch(
                    `${base}/api/albums/${noJacketRequired}/editions`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            releaseId: usCd,
                            name: 'Tour edition',
                        }),
                    },
                );
                assert.equal(made.ok, true, await made.text());
                const saved = await readSelections(base);

                const save = dialog.getByRole('button', {
                    name: 'Save selections',
                });
                await save.click();
                await dialog
                    .getByRole('alert')
                    .filter({ hasText: /Editions .* changed.*choose again/iu })
                    .waitFor();
                assert.deepEqual(await readSelections(base), saved);
                // Every current Edition, with its saved selection.
                assert.equal(await edition('Tour edition').isChecked(), false);
                assert.equal(
                    await edition('Deluxe edition').isChecked(),
                    false,
                );
                assert.equal(
                    await dialog.getByRole('switch').count(),
                    saved.editions.length,
                );

                // The new choice is saved, and the picker has the Releases
                // where they are now.
                await edition('Tour edition').check();
                const tour = dialog.getByRole('group', {
                    name: 'Tour edition',
                });
                await tour
                    .getByRole('checkbox', { name: 'CD', exact: true })
                    .check();
                await tour
                    .getByText('Choose exact Releases', { exact: true })
                    .click();
                await tour
                    .getByRole('checkbox', { name: /1985$/u })
                    .first()
                    .waitFor();
                await save.click();
                await dialog.waitFor({ state: 'hidden' });
                const chosen = (await readSelections(base)).editions.find(
                    ({ name }) => name === 'Tour edition',
                );
                assert.deepEqual(
                    list === 'Library'
                        ? chosen?.libraryFormats
                        : chosen?.wishlistFormats,
                    ['cd'],
                );
            }),
    );

test(
    'a dialog that the page already knows is outdated does not ask to confirm removals',
    { timeout: 180_000 },
    () =>
        withDemoApp('outdated-edition-dialog', async (base, page) => {
            const before = await readSelections(base);
            const [first] = before.editions;
            assert.ok(first);
            // The Edition with the Copy has another ID once discovery ends.
            const shown = (id: string): Selections => ({
                ...before,
                editions: before.editions.map((edition) =>
                    edition === first
                        ? {
                              ...edition,
                              id,
                              libraryFormats: ['cd'],
                              copies: [{ releaseId: null, formats: ['cd'] }],
                          }
                        : edition,
                ),
            });
            let current = shown(first.id);
            const discovery = heldRequests();
            const saves: string[] = [];
            await page.route('**/selections', (route) => {
                if (route.request().method() === 'GET')
                    return route.fulfill({ json: current });
                saves.push(route.request().method());
                return route.fulfill({ json: current });
            });
            await page.route('**/releases?*', async (route) => {
                if (route.request().method() !== 'PUT') return route.fallback();
                await discovery.hold();
                return route.fulfill({
                    json: {
                        releases: [],
                        nextOffset: null,
                        incomplete: false,
                        fresh: true,
                    },
                });
            });

            await page.goto(`${base}/albums/${noJacketRequired}`);
            await openAlbumMenuItem(page, 'Refresh releases');
            await discovery.held();
            await openAlbumMenuItem(page, 'Manage Library');
            const dialog = page.getByRole('dialog');
            await dialog.waitFor();
            current = shown('00000000-0000-4000-8000-0000000000f1');
            const refetched = page.waitForResponse(
                (response) =>
                    response.url().endsWith('/selections') &&
                    response.request().method() === 'GET',
            );
            discovery.releaseAll();
            await (await refetched).finished();

            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            await dialog
                .getByRole('alert')
                .filter({ hasText: /choose again/iu })
                .waitFor();
            assert.equal(await question(page).count(), 0);
            assert.deepEqual(saves, []);
        }),
);
