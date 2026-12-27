import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const { loadSheet, showSheet } = (await import(
    new URL('../scripts/sheet.mjs', import.meta.url).href
)) as typeof import('../scripts/sheet.mjs');

const script = fileURLToPath(new URL('../scripts/sheet.mjs', import.meta.url));

/** A folder with pictures of one colour each, and a browser to make them. */
async function pictures(context: TestContext) {
    const dir = mkdtempSync(join(tmpdir(), 'discfolio-sheet-'));
    const browser = await chromium.launch();
    context.after(async () => {
        await browser.close();
        rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    });
    const page = await browser.newPage();

    async function picture(
        name: string,
        width: number,
        height: number,
        colour: string,
    ) {
        await page.setViewportSize({ width, height });
        await page.setContent(`<body style="background:${colour}">`);
        await page.screenshot({ path: join(dir, name) });
        return join(dir, name);
    }

    function sheet(spec: unknown) {
        writeFileSync(join(dir, 'sheet.json'), JSON.stringify(spec));
        return spawnSync(
            process.execPath,
            [script, 'sheet.json', 'out/sheet.png'],
            { cwd: dir, encoding: 'utf8', windowsHide: true },
        );
    }

    return { dir, page, picture, sheet };
}

test('a sheet takes a JPEG picture with either ending', async (context) => {
    const { dir, page } = await pictures(context);
    for (const name of ['a.jpg', 'b.jpeg'])
        await page.screenshot({ path: join(dir, name), type: 'jpeg' });
    writeFileSync(
        join(dir, 'sheet.json'),
        JSON.stringify({
            columns: ['Today', 'A'],
            rows: [{ name: 'Row', cells: ['a.jpg', 'b.jpeg'] }],
        }),
    );
    await showSheet(page, loadSheet(join(dir, 'sheet.json'), dir));
    assert.equal(await page.locator('img[src^="data:image/jpeg;"]').count(), 2);
});

test('a sheet keeps the pictures their size, each below its labels', async (context) => {
    const { dir, page, picture } = await pictures(context);
    await picture('today.png', 120, 80, '#ff0000');
    await picture('a.png', 1600, 60, '#00ff00');
    await picture('a-3x.png', 90, 70, '#0000ff');
    writeFileSync(
        join(dir, 'sheet.json'),
        JSON.stringify({
            title: 'Buttons <b>',
            columns: ['Today', 'A', 'B'],
            rows: [
                {
                    name: 'Library, 390 wide',
                    cells: [
                        'today.png',
                        {
                            label: 'A: a long label that says what changed',
                            picture: ['a.png', 'a-3x.png'],
                        },
                    ],
                },
                {
                    name: 'Wishlist',
                    cells: [null, null, { label: 'B', picture: 'today.png' }],
                },
            ],
        }),
    );
    await page.setViewportSize({ width: 800, height: 600 });
    await showSheet(page, loadSheet(join(dir, 'sheet.json'), dir));

    const boxes = await page.evaluate(() => {
        const box = (element: Element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return { x, y, width, height, bottom: y + height };
        };
        const all = (selector: string) =>
            [...document.querySelectorAll(selector)].map(box);
        return {
            images: all('img'),
            headings: all('thead th'),
            labels: all('.label'),
            names: [...document.querySelectorAll('tbody th')].map(
                (name) => name.textContent,
            ),
            title: document.querySelector('h1')?.textContent,
        };
    });
    assert.equal(boxes.title, 'Buttons <b>');
    assert.deepEqual(boxes.names, ['Library, 390 wide', 'Wishlist']);
    assert.deepEqual(
        boxes.images.map(({ width, height }) => [width, height]),
        [
            [120, 80],
            [1600, 60],
            [90, 70],
            [120, 80],
        ],
    );
    const [today, a, enlarged, b] = boxes.images;
    const [, headingToday, headingA, headingB] = boxes.headings;
    const [labelA, labelB] = boxes.labels;
    assert.ok(today && a && enlarged && b && labelA && labelB);
    assert.ok(headingToday && headingA && headingB);
    // Each picture stands under its own column heading.
    const inset = today.x - headingToday.x;
    assert.deepEqual([a.x - headingA.x, b.x - headingB.x], [inset, inset]);
    assert.ok(headingA.bottom <= labelA.y && labelA.bottom <= a.y);
    assert.ok(labelB.bottom <= b.y);
    assert.equal(enlarged.x, a.x);
    assert.ok(enlarged.y >= a.bottom);
});

test('npm run sheet writes one PNG with the whole sheet', async (context) => {
    const { dir, page, picture, sheet } = await pictures(context);
    await picture('wide.png', 1600, 50, '#00ff00');
    const run = sheet({
        columns: ['Today', 'A'],
        rows: [{ name: 'Row', cells: ['wide.png', 'wide.png'] }],
    });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /sheet\.png/u);

    const png = readFileSync(join(dir, 'out', 'sheet.png'));
    const green = await page.evaluate(async (base64) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height);
        const drawing = canvas.getContext('2d');
        if (!drawing) throw new Error('No canvas.');
        drawing.drawImage(image, 0, 0);
        const { data } = drawing.getImageData(0, 0, image.width, image.height);
        let count = 0;
        for (let i = 0; i < data.length; i += 4)
            if (data[i] === 0 && data[i + 1] === 255 && data[i + 2] === 0)
                count++;
        return count;
    }, png.toString('base64'));
    // Both pictures whole, with nothing drawn over them.
    assert.equal(green, 2 * 1600 * 50);
});

test('a missing picture fails with its path and writes nothing', async (context) => {
    const { dir, picture, sheet } = await pictures(context);
    await picture('here.png', 10, 10, '#000000');
    const run = sheet({
        columns: ['Today', 'A'],
        rows: [
            { name: 'Row', cells: ['here.png', 'gone.png'] },
            { name: 'Other', cells: [{ picture: ['here.png', 'lost.png'] }] },
        ],
    });
    assert.equal(run.status, 1);
    assert.ok(run.stderr.includes(join(dir, 'gone.png')), run.stderr);
    assert.ok(run.stderr.includes(join(dir, 'lost.png')), run.stderr);
    assert.ok(!existsSync(join(dir, 'out')));
});

test('an input that is not a sheet fails and writes nothing', async (context) => {
    const { dir, sheet } = await pictures(context);
    for (const [spec, message] of [
        [{ columns: ['A'] }, /rows/u],
        [
            { columns: ['A'], rows: [{ name: 'Row', cells: [null, null] }] },
            /more cells than/u,
        ],
    ] as const) {
        const run = sheet(spec);
        assert.equal(run.status, 1);
        assert.match(run.stderr, message);
    }
    assert.ok(!existsSync(join(dir, 'out')));
});
