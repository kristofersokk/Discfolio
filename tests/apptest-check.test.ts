import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const { findMisnamedAppTests, scanOutsideTests, scanTests } = (await import(
    new URL('../scripts/apptest-check.mjs', import.meta.url).href
)) as typeof import('../scripts/apptest-check.mjs');

const playwright = "import { chromium } from 'playwright';\n";

test('a test that starts a browser without the .app ending is reported', () => {
    assert.deepEqual(
        findMisnamedAppTests(new Map([['tests/x.test.ts', playwright]])),
        [
            'tests/x.test.ts: starts a browser (Playwright) but does not end in .app.test.ts',
        ],
    );
    assert.deepEqual(
        findMisnamedAppTests(new Map([['tests/x.app.test.ts', playwright]])),
        [],
    );
});

test('an .app.test.ts file that starts nothing is reported', () => {
    const text = "import type { Page } from 'playwright';\n";
    assert.deepEqual(
        findMisnamedAppTests(new Map([['tests/x.app.test.ts', text]])),
        [
            'tests/x.app.test.ts: ends in .app.test.ts but starts no browser, app, demo or build',
        ],
    );
});

const reported = (text: string) =>
    findMisnamedAppTests(new Map([['tests/x.test.ts', text]])).length === 1;

test('starting the app, a demo or a build counts', () => {
    for (const text of [
        "spawn(process.execPath, [join(root, 'scripts', 'browser-test-server.mjs')], { windowsHide: true });",
        "spawn(process.execPath, ['scripts/demo-mode.mjs'], { windowsHide: true });",
        "spawn(process.execPath, ['scripts/run-server.mjs', 'dev'], { windowsHide: true });",
        "spawn(process.execPath, ['scripts/start-standalone.mjs'], { windowsHide: true });",
        "spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start'], { windowsHide: true });",
        "spawn(\n    process.execPath,\n    [\n        'node_modules/next/dist/bin/next',\n        'build',\n    ],\n, { windowsHide: true });",
        "execSync('npm run build');",
        "import next from 'next';",
        "const { chromium } = await import('playwright');",
    ])
        assert.ok(reported(text), text);
});

test('dev, demo, build and start count through npm, npx and next', () => {
    for (const text of [
        "spawnSync('npm', ['run', 'build'], { windowsHide: true });",
        "spawn('npm', ['run', 'demo'], { windowsHide: true });",
        "spawn('npm.cmd', [\n    'run',\n    'dev',\n], { windowsHide: true });",
        "spawn('npm', ['start'], { windowsHide: true });",
        "spawn('npx', ['next', 'dev'], { windowsHide: true });",
        "execFileSync('next', ['build'], { windowsHide: true });",
        "execSync('npm run demo', { windowsHide: true });",
        "execSync('npm run dev', { windowsHide: true });",
        "execSync('npm start', { windowsHide: true });",
        "exec('npx next start -p 3000', { windowsHide: true });",
        'execSync(`next build`, { windowsHide: true });',
    ])
        assert.ok(reported(text), text);
});

test('spawning a script that starts the app counts, importing shot.mjs does not', () => {
    for (const text of [
        "spawnSync(process.execPath, ['scripts/check-standalone.mjs'], { windowsHide: true });",
        "spawn(process.execPath, ['scripts/shot.mjs', '/demo'], { windowsHide: true });",
        "execFileSync(process.execPath, [join(root, 'scripts', 'shot.mjs')], { windowsHide: true });",
    ])
        assert.ok(reported(text), text);
    assert.ok(
        !reported(
            "const shot = await import(\n    new URL('../scripts/shot.mjs', import.meta.url).href\n);",
        ),
    );
});

test('a command that a test only quotes as data does not count', () => {
    for (const text of [
        "const commands = ['npm run dev', 'npm run demo', 'npm start'];",
        "check('npm run build');",
        "const row = { commandLine: 'npx next dev' };",
        "guard({ command: 'npm run lint && npm run build' });",
        "spawnSync('npm', ['run', 'lint'], { windowsHide: true });",
        "execSync('npm run build:types', { windowsHide: true });",
    ])
        assert.ok(!reported(text), text);
});

test('either Playwright package counts, but a type-only import does not', () => {
    assert.ok(reported("import { test } from '@playwright/test';"));
    assert.ok(reported("import { type Page, chromium } from 'playwright';"));
    for (const text of [
        "import { type Page } from 'playwright';",
        "import {\n    type Browser,\n    type Page,\n} from 'playwright';",
        "import type { Page } from '@playwright/test';",
        "let page: typeof import('playwright');",
    ])
        assert.ok(!reported(text), text);
});

test('a test file the normal level would skip is reported', () => {
    for (const name of [
        'x.test.mjs',
        'x.test.js',
        'x.test.mts',
        'x.test.cts',
        'x.test.cjs',
        'x-test.ts',
        'x_test.ts',
        'test-x.ts',
        'test.mjs',
        'test/x.ts',
    ])
        assert.deepEqual(
            findMisnamedAppTests(new Map([[`tests/${name}`, '']])),
            [
                `tests/${name}: npm test runs it but the normal level does not, since it does not end in .test.ts`,
            ],
        );
    for (const name of [
        'setup/isolate-local-state.mjs',
        'support/demo-app.ts',
        'support/latest.ts',
    ])
        assert.deepEqual(
            findMisnamedAppTests(new Map([[`tests/${name}`, '']])),
            [],
        );
});

test('small scripts, git, node and mentions of starters stay normal tests', () => {
    for (const text of [
        "spawnSync(process.execPath, ['scripts/prepare-standalone.mjs'], { windowsHide: true });",
        "execFileSync('git', ['init'], { windowsHide: true });",
        "spawnSync(process.execPath, ['--eval', script], { windowsHide: true });",
        "const commandLine = 'node C:/r/node_modules/next/dist/bin/next dev';",
        "const checks = ['test', 'build', 'test:standalone'];",
        "new URL('../scripts/shot.mjs', import.meta.url);",
        "import type { NextRequest } from 'next/server';",
    ])
        assert.ok(!reported(text), text);
});

test('a test starts what its support helpers start', () => {
    const files = new Map([
        ['tests/support/page.ts', playwright],
        ['tests/support/app.ts', "import { open } from './page';\n"],
        ['tests/x.test.ts', "import { run } from './support/app';\n"],
        ['tests/y.app.test.ts', "import { run } from './support/app';\n"],
    ]);
    assert.deepEqual(findMisnamedAppTests(files), [
        'tests/x.test.ts: starts a browser (Playwright) but does not end in .app.test.ts',
    ]);
});

test('a helper imported for its side effects counts', () => {
    const files = new Map([
        ['tests/support/page.ts', playwright],
        ['tests/x.test.ts', "import './support/page.ts';\n"],
    ]);
    assert.equal(findMisnamedAppTests(files).length, 1);
});

test('running the browser test server only to see it refuse is allowed', () => {
    const refusal =
        "spawnSync('node', ['scripts/browser-test-server.mjs'], { windowsHide: true });\n";
    const path = 'tests/browser-test-server.test.ts';
    assert.deepEqual(findMisnamedAppTests(new Map([[path, refusal]])), []);
    assert.equal(
        findMisnamedAppTests(new Map([[path, refusal + playwright]])).length,
        1,
    );
});

test('scanTests reads the test files and helpers of a directory', () => {
    const root = mkdtempSync(join(tmpdir(), 'apptest-'));
    try {
        mkdirSync(join(root, 'tests', 'support'), { recursive: true });
        writeFileSync(join(root, 'tests', 'support', 'app.ts'), playwright);
        writeFileSync(
            join(root, 'tests', 'x.test.ts'),
            "import { run } from './support/app';\n",
        );
        assert.deepEqual(scanTests(root), [
            'tests/x.test.ts: starts a browser (Playwright) but does not end in .app.test.ts',
        ]);
        renameSync(
            join(root, 'tests', 'x.test.ts'),
            join(root, 'tests', 'x.app.test.ts'),
        );
        assert.deepEqual(scanTests(root), []);
        writeFileSync(join(root, 'tests', 'y.test.mts'), '');
        assert.equal(scanTests(root).length, 1);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

// A git repository in a temporary folder with these files, all of them tracked
// but the ignored ones.
function withRepository(names: string[], run: (root: string) => void) {
    const root = mkdtempSync(join(tmpdir(), 'apptest-'));
    try {
        const git = (...args: string[]) =>
            execFileSync('git', args, { cwd: root, windowsHide: true });
        git('init', '--quiet');
        writeFileSync(join(root, '.gitignore'), 'node_modules/\n.next/\n');
        for (const name of names) {
            mkdirSync(dirname(join(root, name)), { recursive: true });
            writeFileSync(join(root, name), '');
        }
        git('add', '.');
        run(root);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}

const runAsTest = (path: string) =>
    `${path}: npm test runs it as a test, since its name matches Node's test patterns; rename it`;

test('a file outside tests/ that npm test would run is reported', () => {
    const names = [
        'scripts/test-example.mjs',
        'scripts/test.js',
        'src/a-test.cjs',
        'src/a.test.ts',
        'src/a_test.mts',
        'test/deep/helper.cts',
    ];
    withRepository(names, (root) =>
        assert.deepEqual(scanOutsideTests(root), names.map(runAsTest)),
    );
});

test('other names, ignored folders and tests/ are not reported outside', () => {
    withRepository(
        [
            'scripts/timings-reporter.mjs',
            'scripts/latest.mjs',
            'src/a.spec.ts',
            'src/test-page.tsx',
            'docs/test-plan.md',
            '.hidden/a.test.mjs',
            'node_modules/package/test.js',
            '.next/server/test.js',
            'tests/x.test.ts',
        ],
        (root) => assert.deepEqual(scanOutsideTests(root), []),
    );
});

test('only tracked files that are still there are reported', () => {
    withRepository(['scripts/test-old.mjs'], (root) => {
        writeFileSync(join(root, 'scripts', 'test-untracked.mjs'), '');
        rmSync(join(root, 'scripts', 'test-old.mjs'));
        assert.deepEqual(scanOutsideTests(root), []);
    });
});
