import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator, Page } from 'playwright';
import { confirmQuestion } from './support/confirmation.ts';
import { withDemoApp } from './support/demo-app.ts';
import { heldRequests } from './support/held-requests.ts';
import { readUntil } from './support/read-until.ts';

// No Jacket Required, of which the demo owns one CD and wishes for nothing.
const albumId = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const cdDate = '1985-04-17';
const vinylDate = '1985';

const button = (page: Page, name: string) =>
    page.getByRole('button', { name, exact: true });
const rowButton = (page: Page, date: string, name: string) =>
    page
        .getByRole('region', { name: 'Releases', exact: true })
        .getByRole('listitem')
        .filter({ has: page.locator(`time[datetime="${date}"]`) })
        .getByRole('button', { name, exact: true });
const pending = (control: Locator) =>
    control.locator('[data-slot="spinner"]').waitFor();

/** Presses Add in the heart's popover, and returns the pressed button. */
async function addWish(page: Page, heart: string) {
    await button(page, heart).click();
    const add = page
        .getByRole('dialog', { name: 'Add to Wishlist' })
        .last()
        .getByRole('button', { name: 'Add', exact: true });
    await add.click();
    return add;
}

/**
 * Opens the page and holds the answer to each change once the app has saved
 * it. `sent` lists the changes, such as "PUT wish".
 */
async function openPage(page: Page, base: string) {
    const answers = heldRequests();
    const sent: string[] = [];
    await page.route(
        /\/api\/albums\/[^/]+\/(selections|wish)$/u,
        async (route) => {
            const method = route.request().method();
            if (method === 'GET') return route.continue();
            sent.push(`${method} ${route.request().url().split('/').at(-1)}`);
            const response = await route.fetch();
            await answers.hold();
            return route.fulfill({ response });
        },
    );
    await page.goto(`${base}/albums/${albumId}`);
    await rowButton(page, cdDate, 'Add to Library').waitFor();
    return { answers, sent };
}

test(
    'a wish waits for another change that is being saved, and shows as saved',
    { timeout: 180_000 },
    () =>
        withDemoApp('overlapping-changes', async (base, page) => {
            const { answers, sent } = await openPage(page, base);

            await rowButton(page, cdDate, 'Add to Library').click();
            await answers.held();
            await pending(await addWish(page, 'Add Album to Wishlist'));
            assert.deepEqual(sent, ['PATCH selections']);
            answers.releaseNext();
            await answers.held();
            answers.releaseNext();
            await rowButton(
                page,
                cdDate,
                'In Library: edit collection…',
            ).waitFor();
            await button(
                page,
                'On Wishlist: change or remove Album wish',
            ).waitFor();

            // Two hearts, one after the other.
            const standard = await addWish(
                page,
                'Add Standard edition to Wishlist',
            );
            await pending(standard);
            await answers.held();
            const deluxe = await addWish(
                page,
                'Add Deluxe edition to Wishlist',
            );
            await pending(deluxe);
            assert.deepEqual(sent.slice(1), ['PUT wish', 'PUT wish']);
            answers.releaseNext();
            await answers.held();
            answers.releaseNext();
            for (const name of ['Standard edition', 'Deluxe edition'])
                await button(
                    page,
                    `On Wishlist: change or remove ${name} wish`,
                ).waitFor();
        }),
);

test(
    'the offer, a Release row and "In Library" wait for another change too',
    { timeout: 180_000 },
    () =>
        withDemoApp('overlapping-changes', async (base, page) => {
            const { answers, sent } = await openPage(page, base);
            await addWish(page, 'Add Album to Wishlist');
            await answers.held();

            // A row waits for the wish.
            const add = rowButton(page, cdDate, 'Add to Library');
            const wishOfRow = rowButton(page, vinylDate, 'Add to Wishlist');
            assert.equal(await wishOfRow.isEnabled(), false);
            answers.releaseNext();
            await add.click();
            await answers.held();
            answers.releaseNext();

            // The offer waits for a row.
            const offer = button(page, 'Remove from Wishlist');
            await offer.waitFor();
            await wishOfRow.click();
            await answers.held();
            await offer.click();
            await pending(offer);
            assert.equal(sent.at(-1), 'PUT wish');
            answers.releaseNext();
            await answers.held();
            assert.equal(sent.at(-1), 'DELETE wish');

            // "In Library" waits for the offer.
            const before = sent.length;
            const inLibrary = button(page, 'In Library: remove Album');
            assert.equal(await inLibrary.isEnabled(), false);
            answers.releaseNext();
            await offer.waitFor({ state: 'detached' });
            await rowButton(page, vinylDate, 'Add to Library').click();
            await answers.held();
            await inLibrary.click();
            await confirmQuestion(page);
            await pending(inLibrary);
            assert.equal(sent.length, before + 1);
            answers.releaseNext();
            await answers.held();
            assert.equal(sent.at(-1), 'DELETE selections');
            answers.releaseNext();
            await page
                .getByRole('alert')
                .filter({ hasText: /^The Copies or wishes .* changed/u })
                .waitFor();
            const shown = await readUntil(
                () =>
                    rowButton(
                        page,
                        vinylDate,
                        'In Library: edit collection…',
                    ).count(),
                (count) => count === 1,
            );
            assert.equal(shown, 1);
        }),
);

test(
    'a Library dialog opened while a row is being saved can still be saved',
    { timeout: 180_000 },
    () =>
        withDemoApp('overlapping-changes', async (base, page) => {
            const { answers } = await openPage(page, base);
            await rowButton(page, cdDate, 'Add to Library').click();
            await answers.held();
            await button(page, 'Album actions').click();
            await page
                .getByRole('menuitem', { name: 'Manage Library' })
                .click();
            const dialog = page.getByRole('dialog', {
                name: 'Library Editions',
            });
            await dialog.getByLabel('Deluxe edition', { exact: true }).check();
            await dialog
                .getByRole('group', { name: 'Deluxe edition', exact: true })
                .getByRole('checkbox', { name: 'CD', exact: true })
                .check();
            await dialog
                .getByRole('button', { name: 'Save selections' })
                .click();
            answers.releaseNext();
            await answers.held();
            answers.releaseNext();
            await dialog.waitFor({ state: 'hidden' });
            await button(page, 'Remove Deluxe edition from Library').waitFor();
            await rowButton(
                page,
                cdDate,
                'In Library: edit collection…',
            ).waitFor();
        }),
);
