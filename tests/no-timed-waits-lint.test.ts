import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';

const root = resolve('.');
const dir = mkdtempSync(join(tmpdir(), 'timed-waits-'));
after(() => rmSync(dir, { recursive: true, force: true }));

// The project's own configuration, so that the files it covers are tested too.
writeFileSync(
    join(dir, '.oxlintrc.json'),
    JSON.stringify({
        ...(JSON.parse(
            readFileSync(join(root, '.oxlintrc.json'), 'utf8'),
        ) as object),
        $schema: undefined,
        jsPlugins: [join(root, 'scripts/lint/discfolio-plugin.mjs')],
    }),
);

const appTest = 'tests/example.app.test.ts';

/** Lints one fixture file and returns the output, or '' when lint passes. */
function lint(source: string, path = appTest): string {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    // Top-level await needs a module, which an import already makes.
    writeFileSync(
        file,
        source.startsWith('import ') ? source : `${source}\nexport {};\n`,
    );
    const result = spawnSync(
        process.execPath,
        [
            join(root, 'node_modules/oxlint/bin/oxlint'),
            '-c',
            join(dir, '.oxlintrc.json'),
            '--deny-warnings',
            file,
        ],
        { encoding: 'utf8', cwd: dir, windowsHide: true },
    );
    return result.status === 0 ? '' : result.stdout + result.stderr;
}

const refused = {
    waitForTimeout: 'await page.waitForTimeout(50);',
    'waitForTimeout by string': "await page['waitForTimeout'](50);",
    'optional waitForTimeout': 'await page?.waitForTimeout(50);',
    'a promise on setTimeout':
        'await new Promise((done) => setTimeout(done, 50));',
    'a promise with a type':
        'await new Promise<void>((done) => setTimeout(done, 50));',
    'a promise with a block body':
        'await new Promise((done) => { setTimeout(done, 50); });',
    'a promise with a function':
        'await new Promise(function (done) { setTimeout(done, 50); });',
    'a promise resolved in a callback':
        'await new Promise((done) => setTimeout(() => done(true), 50));',
    'a promise resolved in a callback block':
        'await new Promise((done) => setTimeout(() => { done(true); }, 50));',
    'a promise on window.setTimeout':
        'await page.evaluate(() => new Promise((done) => window.setTimeout(done, 50)));',
    'a promise that voids the timer':
        'await new Promise((done) => void setTimeout(done, 50));',
    'a promise with a type assertion':
        'await new Promise((done) => setTimeout(done as () => void, 50) as unknown);',
    'a promise on an unreferenced timer':
        'await new Promise((done) => setTimeout(done, 50).unref());',
    'a promise that unreferences the timer afterwards':
        'await new Promise((done) => { const t = setTimeout(done, 50); t.unref(); });',
    'a wait inside a promise in a race':
        'await Promise.race([work(), pause().then(() => new Promise((done) => setTimeout(done, 50)))]);',
    'a wait in Promise.all':
        'await Promise.all([work(), new Promise((done) => setTimeout(done, 50))]);',
    'node:timers/promises':
        "import { setTimeout } from 'node:timers/promises';\nawait setTimeout(50);",
    'timers/promises under another name':
        "import { setTimeout as wait } from 'timers/promises';\nawait wait(50);",
    'timers/promises as a namespace':
        "import * as timers from 'node:timers/promises';\nawait timers.setTimeout(50);",
    'timers/promises as a default import':
        "import timers from 'node:timers/promises';\nawait timers.setTimeout(50);",
    'the timers/promises scheduler':
        "import { scheduler } from 'node:timers/promises';\nawait scheduler.wait(50);",
    'timers/promises imported dynamically':
        "const { setTimeout: wait } = await import('node:timers/promises');\nawait wait(50);",
};

for (const [name, source] of Object.entries(refused)) {
    test(`an app test may not use ${name}`, () => {
        const output = lint(source).replace(/\s+/gu, ' ');
        assert.match(output, /no-timed-waits/u);
        assert.match(output, /Wait for the state/u);
        assert.match(output, /hold the response with a promise/u);
    });
}

test('other promises and timers pass', () => {
    for (const source of [
        "await page.waitForFunction(() => document.title === 'x');",
        'await new Promise((done) => requestAnimationFrame(done));',
        'await new Promise((done) => server.close(done));',
        // A time limit on other work, not a wait.
        "await new Promise((done, fail) => { child.once('exit', done); setTimeout(fail, 50); });",
        "await new Promise((done, fail) => { setTimeout(() => fail(new Error('late')), 50); });",
        'setTimeout(() => child.kill(), 50);',
        'await Promise.race([work(), new Promise((done) => setTimeout(done, 50))]);',
        "await Promise.race([work(), new Promise((done) => setTimeout(() => done('late'), 50).unref())]);",
        "import { setTimeout as wait } from 'node:timers/promises';\nawait Promise.race([work(), wait(50)]);",
        'await Promise.race([work(), page.waitForTimeout(50)]);',
        "import { setImmediate } from 'node:timers/promises';\nawait setImmediate();",
    ])
        assert.equal(lint(source), '', source);
});

test('files that are not app tests may use timed waits', () => {
    for (const path of ['tests/example.test.ts', 'tests/support/example.ts'])
        assert.equal(lint(refused.waitForTimeout, path), '', path);
});

const rule = 'discfolio/no-timed-waits';
const wait = refused.waitForTimeout;

test('a disable comment with a reason passes', () => {
    for (const source of [
        `// oxlint-disable-next-line ${rule} -- no request may follow\n${wait}`,
        `/* eslint-disable-next-line ${rule} -- no request may follow */\n${wait}`,
        `${wait} // oxlint-disable-line ${rule} -- no request may follow`,
        `/* oxlint-disable ${rule} -- no request may follow */\n${wait}`,
    ])
        assert.equal(lint(source), '', source);
});

test('a disable comment without a reason fails', () => {
    for (const source of [
        `// oxlint-disable-next-line ${rule}\n${wait}`,
        `// oxlint-disable-next-line ${rule} --\n${wait}`,
        `// eslint-disable-next-line no-console, ${rule}\n${wait}`,
        `${wait} // oxlint-disable-line ${rule}`,
        `/* oxlint-disable ${rule} */\n${wait}`,
        // Without rule names, a comment disables every rule.
        `// oxlint-disable-next-line\n${wait}`,
        `await page.goto('/');\n${wait} // oxlint-disable-line`,
        `await page.goto('/');\n/* oxlint-disable */\n${wait}`,
    ])
        assert.match(lint(source), /explained-timed-waits/u, source);
});

test('a disable comment for another rule needs no reason here', () => {
    assert.equal(
        lint('// oxlint-disable-next-line no-console\nconsole.log(1);'),
        '',
    );
});
