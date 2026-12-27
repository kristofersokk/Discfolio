import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { transitionDone } from './support/transition-done.ts';

// The demo Album with three Editions.
const albumPath = '/albums/e6c09cdc-f128-4c56-a00e-a1a1872947fb';
const artistPath = '/artists/fc3e8983-1f51-4c80-b2b5-146bf2162dc2';

/** What a failed cover shows, all measured at once. */
async function measure(cover: Locator) {
    await cover.getByRole('button').waitFor();
    return cover.evaluate(async (element) => {
        // A card grows as it enters.
        for (let node = element; node.parentElement; node = node.parentElement)
            await Promise.allSettled(
                node.getAnimations().map((animation) => animation.finished),
            );
        const frame = element.getBoundingClientRect();
        const outside = (box: DOMRect) =>
            Math.max(
                frame.left - box.left,
                box.right - frame.right,
                frame.top - box.top,
                box.bottom - frame.bottom,
            );
        const textBox = (node: Element) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect();
        };
        const button = element.querySelector('button')!;
        const message = element.querySelector('[role=alert], [role=status]')!;
        const pressable = button.getBoundingClientRect();
        const center = document.elementFromPoint(
            pressable.x + pressable.width / 2,
            pressable.y + pressable.height / 2,
        );
        return {
            width: frame.width,
            height: frame.height,
            button: { width: pressable.width, height: pressable.height },
            pressed: center !== null && button.contains(center),
            buttonOutside: outside(pressable),
            labelOutside: outside(textBox(button)),
            // A visually hidden message is one pixel large.
            messageShown: message.getBoundingClientRect().width > 1,
            messageOutside: outside(textBox(message)),
            marked:
                button
                    .querySelector('[data-slot="error-mark"]')
                    ?.checkVisibility() ?? false,
        };
    });
}

test(
    'a failed cover shows a Retry that fits at every size',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('failed-cover', async (base, page) => {
            await page.route(
                /\/api\/(albums|releases)\/[^/]+\/artwork/u,
                (route) => route.fulfill({ status: 503 }),
            );
            const album = async () => {
                await page.goto(`${base}${albumPath}`);
                await page.locator('.release-row').first().waitFor();
            };
            const dialog = async () => {
                await album();
                await page
                    .getByRole('button', { name: 'Album actions' })
                    .click();
                await page
                    .getByRole('menuitem', { name: 'Manage Library' })
                    .click();
                const opened = page.getByRole('dialog');
                await opened.locator('.edition-switch').first().click();
                await opened.locator('summary').first().click();
            };
            const open = (path: string) => async () => {
                await page.goto(`${base}${path}`);
            };
            const edition = page.locator('.edition-card').first();
            const row = page.locator('.release-row').first();
            const pick = page.locator('.release-pick').first();
            const hero = page.getByRole('region', { name: 'Album details' });
            const card = page.locator('.album-card').first();
            const cardTitle = card.locator('.card-primary-link strong');
            for (const { view, width, show, area, title, size } of [
                {
                    view: 'exact Release in the collection dialog',
                    width: 1280,
                    show: dialog,
                    area: pick,
                    title: pick.locator('h3'),
                    size: 64,
                },
                {
                    view: 'exact Release in the collection dialog',
                    width: 390,
                    show: dialog,
                    area: pick,
                    title: pick.locator('h3'),
                    size: 48,
                },
                {
                    view: 'Edition card',
                    width: 390,
                    show: album,
                    area: edition,
                    title: edition.locator('h3'),
                    size: 71,
                },
                {
                    // The narrowest cover, as on a phone with zoomed text.
                    view: 'Edition card',
                    width: 240,
                    show: album,
                    area: edition,
                    title: edition.locator('h3'),
                    size: 40,
                },
                {
                    view: 'Release row',
                    width: 1280,
                    show: album,
                    area: row,
                    title: row.locator('h4'),
                    size: 104,
                },
                {
                    view: 'Release row',
                    width: 390,
                    show: album,
                    area: row,
                    title: row.locator('h4'),
                    size: 100,
                },
                ...[1280, 390].map((width) => ({
                    view: 'discography card',
                    width,
                    show: open(artistPath),
                    area: card,
                    title: cardTitle,
                    size: 80,
                })),
                ...[1280, 390].flatMap((width) => [
                    {
                        view: 'Library card',
                        width,
                        show: open('/'),
                        area: card,
                        title: cardTitle,
                        size: null,
                    },
                    {
                        view: 'Album panel',
                        width,
                        show: album,
                        area: hero,
                        title: hero.locator('h1'),
                        size: null,
                    },
                ]),
                {
                    view: 'Edition card',
                    width: 1280,
                    show: album,
                    area: edition,
                    title: edition.locator('h3'),
                    size: null,
                },
            ])
                await t.test(`${view}, ${width} wide`, async () => {
                    await page.setViewportSize({ width, height: 900 });
                    await show();
                    await transitionDone(page);
                    const cover = area
                        .locator('.album-art, .release-artwork')
                        .first();
                    await cover.scrollIntoViewIfNeeded();
                    const shown = await measure(cover);
                    const measured = JSON.stringify(shown);
                    assert.ok(
                        Math.abs(shown.width - shown.height) <= 1,
                        `the cover is square: ${measured}`,
                    );
                    assert.ok(shown.buttonOutside <= 0.5, measured);
                    assert.ok(shown.labelOutside <= 0.5, measured);
                    assert.ok(shown.button.width >= 24, measured);
                    assert.ok(shown.button.height >= 24, measured);
                    assert.ok(shown.pressed, measured);
                    if (size === null) {
                        assert.ok(shown.width > 104, measured);
                        assert.equal(shown.messageShown, true);
                        assert.ok(shown.messageOutside <= 0.5, measured);
                        assert.equal(shown.marked, false);
                    } else {
                        // The button is the whole cover.
                        assert.ok(
                            Math.abs(shown.width - size) <= 1,
                            `expected ${size}: ${measured}`,
                        );
                        assert.ok(
                            Math.abs(shown.button.width - shown.width) <= 0.5 &&
                                Math.abs(shown.button.height - shown.height) <=
                                    0.5,
                            measured,
                        );
                        assert.equal(shown.messageShown, false);
                        assert.equal(shown.marked, true);
                    }
                    // Screen readers hear the failure at every size.
                    await cover
                        .getByRole(
                            (await cover.getByRole('alert').count())
                                ? 'alert'
                                : 'status',
                        )
                        .getByText('Artwork could not be loaded.')
                        .waitFor({ state: 'attached' });
                    const name = await title.textContent();
                    await cover
                        .getByRole('button', {
                            name: `Retry artwork of ${name}`,
                            exact: true,
                        })
                        .waitFor();
                });
        }),
);
