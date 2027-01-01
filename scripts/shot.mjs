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
         [--click <css> ...] [--press <key> ...] [--hover <css> ...]
         [--hold <url-pattern> ...] [--fail <url-pattern> ...]
         [--answer "<url-pattern> <status> [<file>]" ...]
         [--changes-after <steps>] [--timeout <ms>] [--height <px>]
       npm run shot -- --recipe <name> [any option above, overriding the recipe]
--click, --press and --hover run in the order given.
--hold, --fail and --answer change requests from the start, or only after
--changes-after steps; 0 is once the page has loaded.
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

/**
 * Gives back the path that was typed. Git Bash turns an argument such as
 * `/albums/1` into a Windows path below the folder it is installed in, such as
 * `C:/Program Files/Git/albums/1`; that folder is known by its MSYS library.
 */
function withoutGitBashFolder(value) {
    if (!/^[a-z]:\//iu.test(value)) return value;
    for (
        let end = value.indexOf('/');
        end !== -1;
        end = value.indexOf('/', end + 1)
    )
        if (existsSync(`${value.slice(0, end)}/usr/bin/msys-2.0.dll`))
            return value.slice(end);
    return value;
}

/**
 * What is done on the page before the picture, in order.
 * @typedef {{ click: string } | { press: string } | { hover: string }} Step
 */
const stepNames = ['click', 'press', 'hover'];

function isStep(value) {
    if (typeof value !== 'object' || value === null) return false;
    const entries = Object.entries(value);
    return (
        entries.length === 1 &&
        stepNames.includes(entries[0][0]) &&
        typeof entries[0][1] === 'string'
    );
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
        /** @type {Step[]} */
        steps: [],
        holds: [],
        fails: [],
        /** @type {{ pattern: string, status: number, file?: string }[]} */
        answers: [],
        changesAfter: undefined,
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
    const parseAnswer = (value) => {
        const [, pattern, status, file] =
            /^(\S+)\s+([2-5]\d\d)(?:\s+(.+))?$/u.exec(value) ?? [];
        if (!pattern)
            fail(
                '--answer must be a URL pattern, a status from 200 to 599 and, if the answer has a body, its file.',
            );
        if (file && !existsSync(file)) fail(`--answer has no file "${file}".`);
        return { pattern, status: Number(status), file };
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
        changesAfter: (value) => {
            if (!/^\d+$/u.test(value))
                fail(
                    '--changes-after must be a whole number of steps, from 0.',
                );
            return Number(value);
        },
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
                args.url = withoutGitBashFolder(value);
                if (/^[a-z]:[\\/]/iu.test(args.url))
                    fail(
                        `--url is the Windows path "${value}"; give a path of the app, such as /demo, or a whole URL.`,
                    );
                break;
            case '--selector':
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
                args.steps.push({ click: value });
                break;
            case '--press':
                args.steps.push({ press: value });
                break;
            case '--hover':
                args.steps.push({ hover: value });
                break;
            case '--fail':
                args.fails.push(value);
                break;
            case '--answer':
                args.answers.push(parseAnswer(value));
                break;
            case '--hold':
                args.holds.push(value);
                break;
            case '--changes-after':
                args.changesAfter = numbers.changesAfter(value);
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
        if (recipe.steps && recipe.clicks)
            fail('A recipe has either steps or clicks, not both.');
        if (
            recipe.steps &&
            !(Array.isArray(recipe.steps) && recipe.steps.every(isStep))
        )
            fail(
                `A recipe's steps must be a list of objects with one of ${stepNames.join(', ')}, such as { "press": "Escape" }.`,
            );
        if (args.steps.length === 0)
            args.steps =
                recipe.steps ??
                (recipe.clicks ?? []).map((click) => ({ click }));
        if (args.answers.length === 0)
            args.answers = (recipe.answers ?? []).map(parseAnswer);
        const flags = {
            url: '--url',
            selectors: '--selector',
            outline: '--outline',
            widths: '--widths',
            out: '--out',
            wait: '--wait',
            holds: '--hold',
            fails: '--fail',
            changesAfter: '--changes-after',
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
    if (
        args.changesAfter !== undefined &&
        args.holds.length + args.fails.length + args.answers.length === 0
    )
        fail('--changes-after needs --hold, --fail or --answer.');
    if (args.changesAfter > args.steps.length)
        fail(
            `--changes-after is ${args.changesAfter}, but there are only ${args.steps.length} steps (--click, --press and --hover).`,
        );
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

/**
 * Decides how the requests that match a pattern end: a held one stays
 * unanswered, so the page keeps its loading state, a failed one gets no answer
 * from the network, and an answered one gets the given status and file. When
 * several patterns match, an answer goes before a failure and a failure before
 * a hold, and the last one given goes first among the same kind. Requests end
 * as usual until `start` is called.
 *
 * `settled` stands in for the network idle wait, which a held request never
 * lets happen: it waits until no other request has been open for half a
 * second. `check` fails if a pattern has matched nothing.
 */
async function changeRequests(page, { holds, fails, answers, timeout }) {
    const open = new Set();
    let changed = Date.now();
    const finished = (request) => {
        open.delete(request);
        changed = Date.now();
    };
    page.on('request', (request) => {
        open.add(request);
        changed = Date.now();
    });
    page.on('requestfinished', finished);
    page.on('requestfailed', finished);
    const unmatched = new Set();
    const change = async (flag, pattern, handle) => {
        const name = `${flag} ${pattern}`;
        unmatched.add(name);
        await page.route(pattern, (route) => {
            unmatched.delete(name);
            return handle(route);
        });
    };
    const start = async () => {
        // Playwright asks the route that was added last first.
        for (const pattern of holds)
            await change('--hold', pattern, (route) =>
                finished(route.request()),
            );
        for (const pattern of fails)
            await change('--fail', pattern, (route) => route.abort('failed'));
        for (const { pattern, status, file } of answers)
            await change('--answer', pattern, (route) =>
                // The file's extension gives the content type.
                route.fulfill({ status, path: file }),
            );
    };
    const until = async (done, message) => {
        const deadline = Date.now() + timeout;
        while (!done()) {
            if (Date.now() >= deadline) throw new Error(message());
            await page.waitForTimeout(50);
        }
    };
    const quiet = () => open.size === 0 && Date.now() - changed >= 500;
    return {
        start,
        settled: () => {
            changed = Date.now();
            return until(
                quiet,
                () => `The page did not settle in ${timeout} ms.`,
            );
        },
        check: () =>
            until(
                () => unmatched.size === 0,
                () => `No request matched ${[...unmatched].join(', ')}.`,
            ),
    };
}

/** Lets a dialog, menu or tooltip finish opening. */
async function animationsDone(page) {
    await page.evaluate(() =>
        Promise.all(
            document
                .getAnimations()
                // A loading state may pulse or spin forever.
                .filter(
                    (animation) =>
                        animation.effect?.getComputedTiming().endTime !==
                        Infinity,
                )
                .map((animation) => animation.finished.catch(() => undefined)),
        ),
    );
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
            const changed =
                args.holds.length + args.fails.length + args.answers.length > 0
                    ? await changeRequests(page, args)
                    : undefined;
            // Without --changes-after, the first request is changed already.
            if (args.changesAfter === undefined) await changed?.start();
            const settled =
                changed?.settled ??
                (() => page.waitForLoadState('networkidle'));
            await page.goto(target, {
                waitUntil: changed ? 'load' : 'networkidle',
            });
            if (changed) await settled();
            if (args.wait) await page.waitForSelector(args.wait);
            // The changes start once `changesAfter` steps are done.
            const changeAfter = async (done) => {
                if (done === args.changesAfter) await changed?.start();
            };
            await changeAfter(0);
            let hovering = false;
            for (const [index, step] of args.steps.entries()) {
                if ('press' in step) await page.keyboard.press(step.press);
                else if ('hover' in step) await page.hover(step.hover);
                else await page.click(step.click);
                if (!('press' in step)) hovering = 'hover' in step;
                await settled();
                await animationsDone(page);
                await changeAfter(index + 1);
            }
            await changed?.check();
            // No step has waited for what the changed requests lead to.
            if (args.changesAfter === args.steps.length) {
                await settled();
                await animationsDone(page);
            }
            if (hovering) {
                // A tooltip opens a moment after the pointer arrives. One that
                // never does is reported when the crop is measured.
                for (const selector of args.selectors)
                    await page
                        .waitForSelector(selector, { state: 'attached' })
                        .catch(() => undefined);
                await animationsDone(page);
            }
            // Moves the pointer off the page content so no hover state shows.
            else await page.mouse.move(0, 0);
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
            await page.screenshot({
                path: file,
                clip,
                fullPage: !fits,
                // Takes a pulsing or spinning loading state at its start.
                animations: args.holds.length > 0 ? 'disabled' : 'allow',
            });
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
