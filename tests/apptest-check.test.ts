import assert from 'node:assert/strict';
import {
    mkdirSync,
    mkdtempSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { findMisnamedAppTests, scanTests } = (await import(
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
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
