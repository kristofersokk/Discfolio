import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Locator } from 'playwright';
import { wrongCursors } from './support/control-cursors.ts';
import { assertFilterRow } from './support/filter-row.ts';
import { waitForServer } from './support/wait-for-server.ts';

async function freePort() {
    const server = createServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
    );
    return address.port;
}

async function stop(child: ChildProcess) {
    // An exited child never emits `exit` again.
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGTERM');
    await once(child, 'exit').catch(() => undefined);
}

const variants = [
    'primary',
    'secondary',
    'tertiary',
    'outline',
    'filled',
    'wishlist',
    'ghost',
    'destructive',
    'link',
];

import { readBoxes } from './support/read-boxes.ts';
import { readUntil } from './support/read-until.ts';

function readLook(button: Locator) {
    return button.evaluate((element) => {
        const style = getComputedStyle(element);
        const { width, height } = element.getBoundingClientRect();
        return {
            width,
            height,
            padding: parseFloat(style.paddingTop),
            lineHeight: parseFloat(style.lineHeight),
            align: style.textAlign,
            wrapStyle: style.getPropertyValue('text-wrap-style'),
        };
    });
}

/**
 * A wrapping button is as high as a normal one while its label fits one line,
 * and centred, balanced and tight once it wraps.
 */
async function assertWrapping(group: Locator) {
    for (const [size, height, padding] of [
        ['sm', 32, 7.2],
        ['md', 36, 8],
        ['lg', 44, 12],
    ] as const) {
        const short = group.getByRole('button', { name: `Load more ${size}` });
        const [normal, wrapping] = await Promise.all([
            readLook(short.nth(0)),
            readLook(short.nth(1)),
        ]);
        assert.equal(normal.height, height, size);
        assert.equal(wrapping.height, height, size);
        assert.equal(wrapping.width, normal.width, size);

        const long = group.getByRole('button', {
            name: new RegExp(`^Load more ${size} Albums by`, 'u'),
        });
        const look = await readLook(long.first());
        assert.ok(look.height > height + 10, `${size} wraps`);
        assert.ok(look.width <= 240, `${size} stays in its box`);
        assert.ok(Math.abs(look.padding - padding) < 0.1, `${size} padding`);
        assert.equal(look.align, 'center', size);
        assert.equal(look.wrapStyle, 'balance', size);
    }

    // Pending keeps the size, and shows the Spinner before the label.
    const long = group.getByRole('button', {
        name: /^Load more md Albums by/u,
    });
    const [idle, pending] = await Promise.all([
        readLook(long.nth(0)),
        readLook(long.nth(1)),
    ]);
    assert.equal(pending.width, idle.width);
    assert.equal(pending.height, idle.height);
    assert.equal(pending.lineHeight, 17.5);
    const [spinnerRight, labelLeft] = await long.nth(1).evaluate((element) => {
        const spinner = element.querySelector('[data-slot="spinner"]')!;
        return [
            spinner.getBoundingClientRect().right,
            spinner.nextElementSibling!.getBoundingClientRect().left,
        ];
    });
    assert.ok(spinnerRight! <= labelLeft!);
}

test(
    'the component gallery shows every shared component in demo mode',
    { timeout: 180_000 },
    async () => {
        const port = await freePort();
        const base = `http://127.0.0.1:${port}`;
        const child = spawn(process.execPath, ['scripts/demo-mode.mjs'], {
            windowsHide: true,
            cwd: process.cwd(),
            env: {
                ...process.env,
                PORT: String(port),
                NEXT_TELEMETRY_DISABLED: '1',
                DISCFOLIO_NEXT_DIST_DIR: 'gallery',
                DISCFOLIO_DEMO_ARTWORK_DIR: join(
                    tmpdir(),
                    'discfolio-no-demo-artwork',
                ),
                DISCFOLIO_DEMO_ARTWORK_DOWNLOAD: '0',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let logs = '';
        for (const stream of [child.stdout, child.stderr])
            stream.on('data', (data: Buffer) => {
                logs += data.toString();
            });
        let browser;
        try {
            await waitForServer(`${base}/demo`, child, {
                logs: () => logs,
                timeout: 150_000,
            });
            browser = await chromium.launch();
            const page = await browser.newPage();
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );

            // The demo page links to the gallery.
            await page.goto(`${base}/demo`);
            await page.getByRole('link', { name: 'Component gallery' }).click();
            await page.waitForURL(`${base}/gallery`);
            await page
                .getByRole('heading', { level: 1, name: 'Component gallery' })
                .waitFor();

            // Every control of every component, pending and disabled ones too.
            assert.deepEqual(await wrongCursors(page), []);

            // The missing-image placeholder, by role and name, per kind.
            const missing = page.getByRole('region', { name: 'Missing image' });
            for (const name of [
                'Cover image missing',
                'Album cover missing',
                'Release cover missing',
                'Artist image missing',
            ])
                assert.equal(
                    await missing.getByRole('img', { name }).count(),
                    4,
                    name,
                );

            const filterField = page.getByRole('region', {
                name: 'Filter field',
            });
            for (const name of ['Empty', 'Filled'])
                await assertFilterRow(
                    filterField.getByRole('region', { name }),
                    {
                        label: 'Filter Library',
                        placeholder: 'Album, artist, or edition',
                    },
                );

            const formatSelector = page.getByRole('region', {
                name: 'Format selector',
            });
            for (const name of ['Segmented', 'Pills'])
                assert.equal(
                    await formatSelector
                        .getByRole('region', { name, exact: true })
                        .getByRole('tablist', { name: 'Formats' })
                        .getByRole('tab')
                        .count(),
                    6,
                    name,
                );
            // Only a selector with too little room shows that it has more.
            for (const [name, shown] of [
                ['Segmented', 0],
                ['Segmented, too narrow', 1],
            ] as const) {
                const chevrons = formatSelector
                    .getByRole('region', { name, exact: true })
                    .locator('[data-slot="segmented-tabs-scroll"]:visible');
                assert.equal(
                    await readUntil(
                        () => chevrons.count(),
                        (count) => count === shown,
                    ),
                    shown,
                    name,
                );
            }

            const button = page.getByRole('region', { name: 'Button' });
            for (const name of [
                'Variants',
                'Sizes',
                'Icon layouts',
                'Icon only',
                'Pending',
                'Disabled',
                'As a link',
                'Wrapping',
            ]) {
                await button.getByRole('heading', { level: 3, name }).waitFor();
            }

            // One row per variant in each section, named by the variant.
            for (const section of ['Variants', 'Disabled', 'Pending']) {
                const rows = button.getByRole('region', { name: section });
                for (const variant of variants)
                    assert.equal(
                        await rows
                            .getByRole('button', { name: variant, exact: true })
                            .count(),
                        1,
                        `${section} ${variant}`,
                    );
            }
            const disabled = button.getByRole('region', { name: 'Disabled' });
            assert.equal(
                await disabled.getByRole('button', { disabled: true }).count(),
                variants.length,
            );
            assert.equal(
                await button
                    .getByRole('region', { name: 'Pending' })
                    .locator('[data-pending]')
                    .count(),
                variants.length,
            );
            const sizes = button.getByRole('region', { name: 'Sizes' });
            for (const size of ['sm', 'md', 'lg', 'inherit'])
                assert.equal(
                    await sizes
                        .getByRole('button', {
                            name: new RegExp(` ${size}$`, 'u'),
                        })
                        .count(),
                    variants.length,
                    size,
                );
            const iconOnly = button.getByRole('region', { name: 'Icon only' });
            for (const size of ['icon-sm', 'icon', 'icon-lg'])
                assert.equal(
                    await iconOnly
                        .getByRole('button', {
                            name: `${size} outline`,
                            exact: true,
                        })
                        .count(),
                    1,
                    size,
                );
            const layouts = button.getByRole('region', {
                name: 'Icon layouts',
            });
            for (const name of ['Leading icon', 'Trailing icon', 'Both icons'])
                await layouts.getByRole('button', { name }).waitFor();
            const links = button.getByRole('region', { name: 'As a link' });
            await links
                .getByRole('link', { name: 'Link to the demo' })
                .waitFor();
            assert.equal(await links.getByRole('link').count(), 3);
            // The disabled link is still a link, announced as disabled.
            assert.equal(
                await links
                    .getByRole('link', { name: 'Disabled link' })
                    .getAttribute('aria-disabled'),
                'true',
            );

            await assertWrapping(
                button.getByRole('region', { name: 'Wrapping' }),
            );

            // A tooltip opens on keyboard focus, on the side it is given. The
            // Tab makes the browser take the focus for the keyboard's: the
            // last input was the click that opened this page.
            const chips = page.getByRole('region', { name: 'Choice chip' });
            for (const [name, widens] of [
                ['With a tick before the text', true],
                ['Steady, with a tick in the padding', false],
            ] as const) {
                const japan = chips
                    .getByRole('region', { name, exact: true })
                    .getByRole('button', { name: 'Japan' });
                const [before] = await readBoxes(japan);
                await japan.click();
                assert.equal(await japan.getAttribute('aria-pressed'), 'true');
                const [after] = await readBoxes(japan);
                assert.ok(before && after);
                assert.equal(after.width > before.width, widens, name);
            }
            for (const name of ['Fading popover', 'Growing popover']) {
                await page.getByRole('button', { name }).click();
                const popover = page.getByRole('dialog', { name });
                await popover.waitFor();
                await page.keyboard.press('Escape');
                await popover.waitFor({ state: 'detached' });
            }

            const tooltips = page.getByRole('region', { name: 'Tooltip' });
            await page.keyboard.press('Tab');
            for (const side of ['top', 'right', 'bottom', 'left']) {
                await tooltips.getByRole('button', { name: side }).focus();
                await page
                    .locator(`[data-slot="tooltip"][data-side="${side}"]`)
                    .getByText(`Tooltip on the ${side}`)
                    .waitFor();
            }

            await tooltips.getByRole('button', { name: 'long' }).focus();
            await page
                .locator('[data-slot="tooltip"]')
                .getByText('A long text, such as the whole title')
                .waitFor();

            // On a phone, a list too long for the dialog scrolls, also by
            // keyboard, and leaves the title and the buttons in view.
            await page.setViewportSize({ width: 390, height: 700 });
            const confirmations = page.getByRole('region', {
                name: 'Confirmation dialog',
            });
            const asked = page.getByRole('alertdialog');
            for (const [name, scrolls] of [
                ['Remove Copies', false],
                ['Remove many Copies', true],
                ['Discard edits', false],
            ] as const) {
                await confirmations
                    .getByRole('button', { name, exact: true })
                    .click();
                const list = asked.getByRole('list');
                assert.equal(
                    await list.evaluate(
                        (element) =>
                            element.scrollHeight > element.clientHeight &&
                            element.tabIndex === 0,
                    ),
                    scrolls,
                    name,
                );
                const [title, cancel, confirm] = await readBoxes(
                    asked.getByRole('heading'),
                    asked.getByRole('button').first(),
                    asked.getByRole('button').last(),
                );
                assert.ok(title!.y >= 0, `${name}: title`);
                assert.ok(confirm!.y + confirm!.height <= 700, name);
                assert.equal(cancel!.width, confirm!.width, name);
                await asked.getByRole('button').first().click();
                await asked.waitFor({ state: 'detached' });
            }
            await page.setViewportSize({ width: 1280, height: 720 });

            const credits = page.getByRole('region', {
                name: 'Artist credits',
            });
            for (const name of ['On a card', 'Elsewhere'])
                await credits
                    .getByRole('region', { name })
                    .getByRole('link', { name: 'Linked Artist' })
                    .waitFor();

            // The saved badges for each place an Album can be saved in.
            const savedStates = page
                .getByRole('region', { name: 'Saved badges' })
                .locator('[data-state]');
            assert.deepEqual(
                await savedStates.evaluateAll((elements) =>
                    elements.map((element) =>
                        [...element.querySelectorAll('.browse-badge')].map(
                            (badge) => badge.textContent,
                        ),
                    ),
                ),
                [
                    ['In Library'],
                    ['On Wishlist'],
                    ['In Library', 'On Wishlist'],
                    [],
                    ['In Library', 'On Wishlist', 'Saved-only'],
                ],
            );
            // Only the saved state is filled.
            assert.deepEqual(
                await savedStates
                    .last()
                    .locator('.browse-badge')
                    .evaluateAll((elements) =>
                        elements.map((element) => {
                            const style = getComputedStyle(element);
                            return [
                                style.backgroundColor === 'rgba(0, 0, 0, 0)',
                                style.borderTopColor === 'rgba(0, 0, 0, 0)',
                            ];
                        }),
                    ),
                [
                    [false, true],
                    [false, true],
                    [true, false],
                ],
            );

            // The Collection action molecule in every state, labelled and
            // icon-only.
            const actions = page.getByRole('region', {
                name: 'Collection action',
            });
            for (const layout of ['labelled', 'icon only']) {
                const group = actions.getByRole('region', {
                    name: `States, ${layout}`,
                });
                for (const [state, list] of [
                    ['Not owned', 'library'],
                    ['Owned', 'library'],
                    ['Not wished', 'wishlist'],
                    ['Wished', 'wishlist'],
                    ['Pending', 'library'],
                    ['Disabled', 'wishlist'],
                ])
                    await group
                        .getByRole('button', {
                            name: `${state} ${list} ${layout}`,
                            exact: true,
                        })
                        .waitFor();
                assert.equal(
                    await group.getByRole('button', { disabled: true }).count(),
                    // Pending and Disabled, at two sizes each.
                    4,
                    layout,
                );
            }

            // The brand, with and without its name.
            const brands = page
                .getByRole('region', { name: 'Brand' })
                .getByRole('link', { name: 'Discfolio', exact: true });
            assert.deepEqual(await brands.allInnerTexts(), ['Discfolio', '']);

            // The back link, with a page to return to and without one.
            const backLinks = page
                .getByRole('region', { name: 'Back link' })
                .getByRole('link', { name: 'Back', exact: true });
            assert.deepEqual(
                await backLinks.evaluateAll((links) =>
                    links.map((link) => link.getAttribute('href')),
                ),
                ['/search?q=RAYE', '/'],
            );

            // The navigation link in each layout: active and inactive, with
            // each state of its count and without one.
            const navigation = page.getByRole('region', {
                name: 'Navigation link',
            });
            const counts = [
                '12 albums',
                'Loading count',
                'Count unavailable',
                null,
            ];
            for (const layout of ['Row', 'Icon', 'Bar']) {
                const links = navigation
                    .getByRole('region', { name: layout })
                    .getByRole('link');
                const shown = await links.evaluateAll((elements) =>
                    elements.map((element) => {
                        const id = element.getAttribute('aria-describedby');
                        return {
                            current: element.getAttribute('aria-current'),
                            busy: element.getAttribute('aria-busy'),
                            count: id
                                ? document.getElementById(id)!.textContent
                                : null,
                            labelled: element.textContent.includes(
                                element.getAttribute('aria-label')!,
                            ),
                        };
                    }),
                );
                assert.deepEqual(
                    shown,
                    ['page', null].flatMap((current) =>
                        counts.map((count) => ({
                            current,
                            busy: count === 'Loading count' ? 'true' : null,
                            count,
                            labelled: layout !== 'Icon',
                        })),
                    ),
                    layout,
                );
            }
        } finally {
            await browser?.close();
            await stop(child);
        }
    },
);

test(
    'the component gallery is not found in a production build',
    { timeout: 60_000 },
    async () => {
        const port = await freePort();
        const base = `http://127.0.0.1:${port}`;
        const child = spawn(
            process.execPath,
            ['scripts/browser-test-server.mjs'],
            {
                windowsHide: true,
                cwd: process.cwd(),
                env: {
                    ...process.env,
                    PORT: String(port),
                    NEXT_TELEMETRY_DISABLED: '1',
                    DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                    DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                },
                stdio: ['ignore', 'pipe', 'pipe'],
            },
        );
        let logs = '';
        for (const stream of [child.stdout, child.stderr])
            stream.on('data', (data: Buffer) => {
                logs += data.toString();
            });
        try {
            const response = await waitForServer(`${base}/gallery`, child, {
                logs: () => logs,
                ready: () => true,
            });
            assert.equal(response.status, 404);
        } finally {
            await stop(child);
        }
    },
);
