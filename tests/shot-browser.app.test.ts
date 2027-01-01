import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
    existsSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// A 100 px square with the dev indicator's element far outside it. A crop of
// both is larger than the square and its padding only if the indicator shows.
const page = `<!doctype html>
<style>
    body { margin: 0; }
    main { width: 100px; height: 100px; }
    nextjs-portal { position: fixed; left: 300px; top: 300px; width: 50px; height: 50px; }
</style>
<main><a href="/next">Next</a></main>
<nextjs-portal></nextjs-portal>`;

// Loads its content when the button is pressed: a 100 px box that pulses for as
// long as the request for the content is open, and a 200 px one afterwards.
const loadingPage = `<!doctype html>
<style>
    body { margin: 0; }
    main { width: 100px; height: 100px; }
    .loading { width: 100px; height: 100px; animation: pulse 1s infinite; }
    .loaded { height: 200px; }
    @keyframes pulse { 50% { opacity: 0.5; } }
</style>
<button>Load</button>
<main></main>
<script>
    document.querySelector('button').addEventListener('click', async () => {
        const main = document.querySelector('main');
        main.innerHTML = '<div class="loading"></div>';
        await fetch('/data');
        main.className = 'loaded';
        main.innerHTML = '';
    });
</script>`;

// Has a height for each way its two requests can end: 200 px if both succeed,
// 300 px if the image fails, 400 px if the data does, and the height that the
// data's own error answer names.
const requestsPage = `<!doctype html>
<style>
    body { margin: 0; }
    img { position: absolute; }
    main { height: 200px; }
</style>
<main></main>
<img alt="" src="/cover.png">
<script>
    const setHeight = (height) => {
        document.querySelector('main').style.height = height + 'px';
    };
    document.querySelector('img').onerror = () => setHeight(300);
    fetch('/data').then(
        async (response) => {
            if (response.status === 503) setHeight((await response.json()).height);
        },
        () => setHeight(400),
    );
</script>`;

// Is 100 px high, 200 px after a click and then a key, and 300 px after a key
// and then a click. Pointing at the button shows a 50 px tip after a moment,
// which goes away with the pointer.
const stepsPage = `<!doctype html>
<style>
    body { margin: 0; }
    main { height: 100px; }
    button { display: block; height: 20px; }
    .tip { height: 50px; }
</style>
<main></main>
<button>Act</button>
<script>
    const main = document.querySelector('main');
    const button = document.querySelector('button');
    let steps = '';
    const step = (name) => {
        steps += name;
        const height = { 'click Escape ': 200, 'Escape click ': 300 }[steps];
        if (height) main.style.height = height + 'px';
    };
    button.addEventListener('click', () => step('click '));
    addEventListener('keydown', (event) => step(event.key + ' '));
    button.addEventListener('mouseenter', () => {
        setTimeout(() => {
            const tip = document.createElement('div');
            tip.className = 'tip';
            document.body.append(tip);
        }, 400);
    });
    button.addEventListener('mouseleave', () =>
        document.querySelector('.tip')?.remove(),
    );
</script>`;

/** Serves `page` and shoots it at 800 px; a shot returns the PNG it wrote. */
async function serveShots(context: TestContext, body = page) {
    const requested: string[] = [];
    const server = createServer((request, response) => {
        requested.push(request.url ?? '');
        response.writeHead(200, { 'Content-Type': 'text/html' });
        // Longer than a shot lasts that does not wait for it.
        if (request.url === '/slow') setTimeout(() => response.end(), 1500);
        else response.end(body);
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const dir = mkdtempSync(join(tmpdir(), 'discfolio-shot-'));
    context.after(() => {
        server.closeAllConnections();
        server.close();
        rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    });
    const { port } = server.address() as AddressInfo;

    async function run(name: string, ...options: string[]) {
        const child = spawn(
            process.execPath,
            [
                fileURLToPath(new URL('../scripts/shot.mjs', import.meta.url)),
                '--url',
                `http://127.0.0.1:${port}/`,
                '--widths',
                '800',
                '--out',
                join(dir, name),
                ...options,
            ],
            { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
        );
        let errors = '';
        child.stderr.on('data', (data: Buffer) => {
            errors += data.toString();
        });
        const [status] = (await once(child, 'close')) as [number | null];
        return { status, errors };
    }

    async function shot(name: string, ...options: string[]) {
        const { status, errors } = await run(name, ...options);
        assert.equal(status, 0, errors);
        return readFileSync(join(dir, `${name}-800.png`));
    }

    return { dir, requested, run, shot };
}

test('a shot hides the dev indicator, also after a click loads another page', async (context) => {
    const { requested, shot } = await serveShots(context);
    async function shotSize(name: string, ...options: string[]) {
        const png = await shot(
            name,
            '--selector',
            'main',
            '--selector',
            'nextjs-portal',
            ...options,
        );
        // A PNG file has its width and height in bytes 16 to 23.
        return [png.readUInt32BE(16), png.readUInt32BE(20)];
    }

    assert.deepEqual(await shotSize('first'), [116, 116]);
    assert.ok(!requested.includes('/next'));
    assert.deepEqual(await shotSize('clicked', '--click', 'a'), [116, 116]);
    assert.ok(requested.includes('/next'), 'the click loaded the next page');
});

test('a shot outlines nothing unless --outline is given', async (context) => {
    const { shot } = await serveShots(context);
    const browser = await chromium.launch();
    context.after(() => browser.close());
    const decoder = await browser.newPage();
    const redPixels = (png: Buffer) =>
        decoder.evaluate(async (base64) => {
            const image = new Image();
            image.src = `data:image/png;base64,${base64}`;
            await image.decode();
            const canvas = new OffscreenCanvas(image.width, image.height);
            const drawing = canvas.getContext('2d');
            if (!drawing) throw new Error('No canvas.');
            drawing.drawImage(image, 0, 0);
            const { data } = drawing.getImageData(
                0,
                0,
                image.width,
                image.height,
            );
            let red = 0;
            for (let i = 0; i < data.length; i += 4)
                if (data[i] === 255 && data[i + 1] === 0 && data[i + 2] === 0)
                    red++;
            return red;
        }, png.toString('base64'));

    assert.equal(await redPixels(await shot('plain', '--selector', 'main')), 0);
    assert.ok(
        (await redPixels(
            await shot('outlined', '--selector', 'main', '--outline', 'main'),
        )) > 0,
    );
});

test('--hold keeps a request open while the picture is taken', async (context) => {
    const { dir, requested, run, shot } = await serveShots(
        context,
        loadingPage,
    );
    const height = async (name: string, ...options: string[]) =>
        (
            await shot(
                name,
                '--selector',
                'main',
                '--click',
                'button',
                ...options,
            )
        ).readUInt32BE(20);

    // The crop has 16 px of padding, of which the button's line covers the top.
    const loaded = await height('loaded');
    requested.length = 0;
    assert.equal(await height('held', '--hold', '**/data'), loaded - 100);
    assert.ok(!requested.includes('/data'), 'the server got no held request');

    const unmatched = await run(
        'unmatched',
        '--selector',
        'main',
        '--hold',
        '**/other',
        '--timeout',
        '3000',
    );
    assert.notEqual(unmatched.status, 0);
    assert.match(unmatched.errors, /No request matched --hold \*\*\/other/u);
    assert.ok(!existsSync(join(dir, 'unmatched-800.png')));
});

test('--fail and --answer decide how a request ends', async (context) => {
    const { dir, requested, run, shot } = await serveShots(
        context,
        requestsPage,
    );
    const body = join(dir, 'busy.json');
    writeFileSync(body, JSON.stringify({ height: 500 }));
    const picture = join(dir, 'cover.svg');
    writeFileSync(
        picture,
        '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
    );
    // The page's own answers are HTML, so the image needs one that is a picture.
    const cover = ['--answer', `**/cover.png 200 ${picture}`];
    const height = async (name: string, ...options: string[]) =>
        (await shot(name, '--selector', 'main', ...options)).readUInt32BE(20) -
        16;

    assert.equal(await height('succeeded', ...cover), 200);
    requested.length = 0;
    assert.equal(await height('no-cover', '--fail', '**/cover.png'), 300);
    assert.ok(!requested.includes('/cover.png'));
    assert.equal(await height('no-data', ...cover, '--fail', '**/data'), 400);
    assert.equal(
        await height('busy', ...cover, '--answer', `**/data 503 ${body}`),
        500,
    );

    const unmatched = await run(
        'unmatched',
        '--selector',
        'main',
        '--fail',
        '**/other',
        '--answer',
        '**/another 404',
        '--timeout',
        '3000',
    );
    assert.notEqual(unmatched.status, 0);
    assert.match(
        unmatched.errors,
        /No request matched --fail \*\*\/other, --answer \*\*\/another/u,
    );
    assert.ok(!existsSync(join(dir, 'unmatched-800.png')));
});

test('clicks and keys run in the order given, and a hover stays', async (context) => {
    const { shot } = await serveShots(context, stepsPage);
    const height = async (name: string, ...options: string[]) =>
        (await shot(name, ...options)).readUInt32BE(20);
    const main = ['--selector', 'main'];
    const click = ['--click', 'button'];
    const press = ['--press', 'Escape'];

    // The crop has 16 px of padding below, and none above at the page's top.
    assert.equal(await height('click-key', ...main, ...click, ...press), 216);
    assert.equal(await height('key-click', ...main, ...press, ...click), 316);
    assert.equal(
        await height('tip', '--selector', '.tip', '--hover', 'button'),
        82,
    );
});

// Asks for the same URL when it loads and again at each click. Its height is
// 100 px for each answer it got, 10 px for each request that is still open and
// 1 px for each that failed.
const refreshPage = `<!doctype html>
<style>
    body { margin: 0; }
    main { height: 0; }
</style>
<main></main>
<button>Refresh</button>
<script>
    let answered = 0;
    let open = 0;
    let failed = 0;
    const render = () => {
        document.querySelector('main').style.height =
            answered * 100 + open * 10 + failed + 'px';
    };
    const load = async () => {
        open++;
        render();
        const ok = await fetch('/data').then(
            (response) => response.ok,
            () => false,
        );
        open--;
        if (ok) answered++;
        else failed++;
        render();
    };
    document.querySelector('button').addEventListener('click', load);
    load();
</script>`;

test('--changes-after leaves the requests before a step unchanged', async (context) => {
    const { shot } = await serveShots(context, refreshPage);
    const height = async (name: string, ...options: string[]) =>
        (
            await shot(
                name,
                '--selector',
                'main',
                '--click',
                'button',
                '--click',
                'button',
                ...options,
            )
        ).readUInt32BE(20) - 16;
    const hold = ['--hold', '**/data'];

    assert.equal(await height('all-loaded'), 300);
    assert.equal(
        await height('from-load', ...hold, '--changes-after', '0'),
        120,
    );
    assert.equal(
        await height('from-step', ...hold, '--changes-after', '1'),
        210,
    );
    assert.equal(
        await height('failing', '--fail', '**/data', '--changes-after', '1'),
        201,
    );
    assert.equal(
        await height(
            'answered',
            '--answer',
            '**/data 503',
            '--changes-after',
            '1',
        ),
        201,
    );
});

// Asks for the same URL once a second until an answer is a 503. Then it loads
// something slow, and is 200 px high instead of 100 px after that.
const pollingPage = `<!doctype html>
<style>
    body { margin: 0; }
    main { height: 100px; }
</style>
<main></main>
<script>
    const poll = async () => {
        const { ok } = await fetch('/data');
        if (ok) return setTimeout(poll, 1000);
        await (await fetch('/slow')).text();
        document.querySelector('main').style.height = '200px';
    };
    setTimeout(poll, 1000);
</script>`;

test('a request changed after the last step is waited for, unless it is held', async (context) => {
    const { shot } = await serveShots(context, pollingPage);
    const height = async (name: string, ...options: string[]) =>
        (
            await shot(
                name,
                '--selector',
                'main',
                '--changes-after',
                '0',
                ...options,
            )
        ).readUInt32BE(20) - 16;

    assert.equal(await height('answered', '--answer', '**/data 503'), 200);
    assert.equal(await height('held', '--hold', '**/data'), 100);
});
