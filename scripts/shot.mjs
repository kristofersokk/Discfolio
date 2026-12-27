import {
    closeSync,
    existsSync,
    mkdirSync,
    openSync,
    readFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readRecord, recordName, runningDemo } from './demo-record.mjs';
import { pidAlive } from './processes.mjs';
import { startDetached } from './start-detached.mjs';

const usage = `Usage: npm run shot -- --url <path-or-url> --selector <css> [--selector <css> ...]
         [--outline <css>] [--widths 1280,390] --out <path-prefix> [--wait <css>]
         [--click <css> ...] [--timeout <ms>] [--height <px>]
       npm run shot -- --recipe <name> [any option above, overriding the recipe]
Recipes are JSON files in scripts/shot-recipes/.`;

const defaultRecipeDir = resolve(
    dirname(fileURLToPath(import.meta.url)),
    'shot-recipes',
);

/** Reads scripts/shot-recipes/<name>.json (or `recipeDir`); throws if absent. */
export function loadRecipe(name, recipeDir = defaultRecipeDir) {
    if (!/^[a-z0-9][a-z0-9-]*$/u.test(name))
        throw new Error(
            `Invalid recipe name "${name}"; use lowercase letters, digits and dashes.\n${usage}`,
        );
    const file = resolve(recipeDir, `${name}.json`);
    if (!existsSync(file))
        throw new Error(`No recipe "${name}" in ${recipeDir}.\n${usage}`);
    return JSON.parse(readFileSync(file, 'utf8'));
}

/** Parses the command line; throws an Error (with usage) on invalid input. */
export function parseShotArgs(argv, { recipeDir } = {}) {
    const args = {
        url: undefined,
        selectors: [],
        outline: undefined,
        widths: [1280, 390],
        out: undefined,
        wait: undefined,
        clicks: [],
        timeout: 30_000,
        height: undefined,
    };
    const fail = (message) => {
        throw new Error(`${message}\n${usage}`);
    };
    const positiveInteger = (value, message) => {
        if (!/^[1-9]\d*$/u.test(value)) fail(message);
        return Number(value);
    };
    // Read the text of a flag, or a recipe's value turned into that text.
    const numbers = {
        widths: (value) =>
            value
                .split(',')
                .map((part) =>
                    positiveInteger(
                        part.trim(),
                        '--widths must be comma-separated positive integers.',
                    ),
                ),
        height: (value) =>
            positiveInteger(
                value,
                '--height must be a positive integer in pixels.',
            ),
        timeout: (value) =>
            positiveInteger(
                value,
                '--timeout must be a positive integer in milliseconds.',
            ),
    };
    // Flags given on the command line replace the recipe's values.
    const given = new Set();
    for (let i = 0; i < argv.length; i++) {
        const flag = argv[i];
        const value = argv[i + 1];
        if (!flag.startsWith('--')) fail(`Unexpected argument "${flag}".`);
        if (value === undefined || value.startsWith('--'))
            fail(`${flag} needs a value.`);
        i++;
        given.add(flag);
        switch (flag) {
            case '--recipe':
                args.recipe = value;
                break;
            case '--height':
                args.height = numbers.height(value);
                break;
            case '--url':
                args.url = value;
                break;
            case '--selector':
                if (!given.has('--selector-seen')) args.selectors = [];
                given.add('--selector-seen');
                args.selectors.push(value);
                break;
            case '--outline':
                args.outline = value;
                break;
            case '--out':
                args.out = value;
                break;
            case '--wait':
                args.wait = value;
                break;
            case '--click':
                if (!given.has('--click-seen')) args.clicks = [];
                given.add('--click-seen');
                args.clicks.push(value);
                break;
            case '--widths':
                args.widths = numbers.widths(value);
                break;
            case '--timeout':
                args.timeout = numbers.timeout(value);
                break;
            default:
                fail(`Unknown option ${flag}.`);
        }
    }
    if (args.recipe) {
        const recipe = loadRecipe(args.recipe, recipeDir);
        const flags = {
            url: '--url',
            selectors: '--selector-seen',
            outline: '--outline',
            widths: '--widths',
            out: '--out',
            wait: '--wait',
            clicks: '--click-seen',
            timeout: '--timeout',
            height: '--height',
        };
        for (const [key, flag] of Object.entries(flags))
            if (recipe[key] !== undefined && !given.has(flag))
                args[key] = numbers[key]
                    ? numbers[key](String(recipe[key]))
                    : recipe[key];
    }
    if (!args.url) fail('--url is required.');
    if (args.selectors.length === 0)
        fail('At least one --selector is required.');
    if (!args.out) fail('--out is required.');
    return args;
}

/** Why a demo that ended early is not ready; `log` holds its output. */
function exitedEarly(pid, log) {
    if (!log)
        return new Error(
            `The demo that was already starting (process ${pid}) exited before it was ready. Its output is where it was started, or in ${demoLog()} if npm run shot started it.`,
        );
    let output = '';
    try {
        output = readFileSync(log, 'utf8').trim();
    } catch {
        // No log: the program that would write it did not get that far.
    }
    const end = output.split(/\r?\n/u).slice(-20).join('\n');
    return new Error(
        output
            ? `The demo exited before it was ready. The end of its output (${log}):\n${end}`
            : 'The demo exited before it was ready, without any output.',
    );
}

/** The file with the output of a demo that `shot` starts, beside its record. */
function demoLog() {
    return recordName().replace(/\.json$/u, '.log');
}

/**
 * Whether the log belongs to a demo that another `shot` started. On Windows the
 * `cmd` that writes a demo's log keeps others from writing to it, so a second
 * shot's `cmd` ends without starting its demo. Elsewhere nothing is locked, and
 * the second demo itself runs.
 */
function logInUse(log) {
    if (process.platform !== 'win32' || !log) return false;
    try {
        closeSync(openSync(log, 'r+'));
        return false;
    } catch (error) {
        return ['EBUSY', 'EPERM', 'EACCES'].includes(error?.code);
    }
}

/**
 * Waits for the demo's URL. Process `pid` runs until the demo ends; `log` has
 * the demo's output if `shot` started it.
 */
async function waitForReady(pid, log) {
    const deadline = Date.now() + 180_000;
    // A demo records itself within seconds of its start.
    const recordDeadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
        const alive = pidAlive(pid);
        const record = readRecord();
        if (record?.url) return record.url;
        if (!alive) {
            // A demo ends at once when another one was started just before it.
            if (record && record.pid !== pid && pidAlive(record.pid)) {
                console.log(
                    'Another demo is already starting; waiting for it...',
                );
                return waitForReady(record.pid);
            }
            // That one may not have recorded itself yet.
            if (Date.now() >= recordDeadline || !logInUse(log))
                throw exitedEarly(pid, log);
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('The demo did not become ready within 180 seconds.');
}

async function ensureDemo() {
    const running = await runningDemo();
    if (running?.url) return running.url;
    if (running) {
        console.log('A demo is still starting; waiting for it...');
        return waitForReady(running.pid);
    }
    console.log('No demo is running; starting one in the background...');
    const log = demoLog();
    const pid = startDetached('scripts/demo-mode.mjs', undefined, { log });
    return waitForReady(pid, log);
}

async function resolveUrl(url) {
    if (/^https?:\/\//iu.test(url)) return url;
    const base = new URL(await ensureDemo());
    return new URL(url, base.origin).href;
}

async function main() {
    const args = parseShotArgs(process.argv.slice(2));
    const target = await resolveUrl(args.url);
    const { chromium } = await import('playwright');
    const browser = await chromium.launch();
    const written = [];
    try {
        for (const width of args.widths) {
            const page = await browser.newPage({
                viewport: {
                    width,
                    height:
                        args.height ?? Number(process.env.SHOT_HEIGHT ?? 900),
                },
            });
            page.setDefaultTimeout(args.timeout);
            // The Next.js dev indicator ("N" badge) covers content; hide it in
            // the shot browser only, so normal dev browsing keeps it. Runs in
            // every page a click loads too, before the page has an element that
            // could hold a <style>.
            await page.addInitScript(() => {
                const sheet = new CSSStyleSheet();
                sheet.replaceSync(
                    'nextjs-portal { display: none !important; }',
                );
                document.adoptedStyleSheets.push(sheet);
            });
            await page.goto(target, { waitUntil: 'networkidle' });
            if (args.wait) await page.waitForSelector(args.wait);
            for (const selector of args.clicks) {
                await page.click(selector);
                await page.waitForLoadState('networkidle');
                // Let a dialog or menu finish opening before the next step.
                await page.evaluate(() =>
                    Promise.all(
                        document
                            .getAnimations()
                            .map((animation) =>
                                animation.finished.catch(() => undefined),
                            ),
                    ),
                );
            }
            // Moves the pointer off the page content so no hover state shows.
            await page.mouse.move(0, 0);
            await page.waitForTimeout(200);
            const box = await page.evaluate(
                ({ selectors, outline }) => {
                    const padding = 16;
                    let left = Infinity;
                    let top = Infinity;
                    let right = -Infinity;
                    let bottom = -Infinity;
                    for (const selector of selectors) {
                        const found = document.querySelectorAll(selector);
                        if (found.length === 0)
                            throw new Error(
                                `No element matches "${selector}".`,
                            );
                        for (const element of found) {
                            const rect = element.getBoundingClientRect();
                            left = Math.min(left, rect.left + scrollX);
                            top = Math.min(top, rect.top + scrollY);
                            right = Math.max(right, rect.right + scrollX);
                            bottom = Math.max(bottom, rect.bottom + scrollY);
                        }
                    }
                    for (const element of outline
                        ? document.querySelectorAll(outline)
                        : []) {
                        element.style.outline = '3px solid red';
                        element.style.outlineOffset = '2px';
                    }
                    const pageWidth = document.documentElement.scrollWidth;
                    const x = Math.max(0, left - padding);
                    const y = Math.max(0, top - padding);
                    const box = {
                        x,
                        y,
                        width: Math.min(pageWidth, right + padding) - x,
                        height: bottom + padding - y,
                    };
                    // Within the viewport and unscrolled, the page coordinates
                    // are viewport coordinates, so no full-page capture (which
                    // can re-lay out fixed and vh-sized elements) is needed.
                    const fits =
                        scrollX === 0 &&
                        scrollY === 0 &&
                        box.x + box.width <= innerWidth &&
                        box.y + box.height <= innerHeight;
                    return { ...box, fits };
                },
                { selectors: args.selectors, outline: args.outline },
            );
            const file = resolve(`${args.out}-${width}.png`);
            mkdirSync(dirname(file), { recursive: true });
            const { fits, ...clip } = box;
            await page.screenshot({ path: file, clip, fullPage: !fits });
            written.push(file);
            await page.close();
        }
    } finally {
        await browser.close();
    }
    for (const file of written) console.log(file);
    if (readRecord())
        console.log(
            'The demo is still running for later shots; stop it with: npm run demo -- --stop',
        );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    main().catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exit(1);
    });
}
