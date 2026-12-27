import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

const { checkWsl, copiedFiles, linuxCommand, namedTests, wslArguments } =
    (await import(
        new URL('../scripts/linux-tests.mjs', import.meta.url).href
    )) as typeof import('../scripts/linux-tests.mjs');

test('the copy leaves out .env files, whatever their folder, ending or case', () => {
    assert.deepEqual(
        copiedFiles([
            'package.json',
            '.env',
            '.env.example',
            '.env.local',
            '.ENV',
            '.envrc',
            'config/.env.production',
            '.env.d/secret.txt',
            'src/env.ts',
            'docs/guard-env-prefixes.md',
            'src/app/[id]/page.tsx',
        ]),
        [
            'package.json',
            'src/env.ts',
            'docs/guard-env-prefixes.md',
            'src/app/[id]/page.tsx',
        ],
    );
});

test('test files are named from the root of the worktree with forward slashes', () => {
    const root = process.cwd();
    assert.deepEqual(
        namedTests(
            [
                'tests/health.test.ts',
                './tests/orm.test.ts',
                join(root, 'tests', 'browser.app.test.ts'),
                ...(process.platform === 'win32'
                    ? [String.raw`tests\library.test.ts`]
                    : []),
            ],
            root,
        ),
        [
            'tests/health.test.ts',
            'tests/orm.test.ts',
            'tests/browser.app.test.ts',
            ...(process.platform === 'win32' ? ['tests/library.test.ts'] : []),
        ],
    );
});

test('a run without test files, or with something else, is refused', () => {
    const refused = (args: string[], message: RegExp) =>
        assert.throws(() => namedTests(args, process.cwd()), message);
    refused([], /Usage: npm run test:linux/u);
    refused(['--test-only'], /Not a test file.*--test-only/u);
    refused(['package.json'], /Not a test file.*package\.json/u);
    refused(['tests/no-such.test.ts'], /no-such\.test\.ts does not exist/u);
    refused(['../other/tests/a.test.ts'], /outside this worktree/u);
});

test('only a run with an app test makes the test build', () => {
    assert.deepEqual(linuxCommand(['tests/processes.test.ts']), {
        browser: false,
        command: ['npm', 'run', 'test:files', '--', 'tests/processes.test.ts'],
    });
    const mixed = ['tests/processes.test.ts', 'tests/browser.app.test.ts'];
    assert.deepEqual(linuxCommand(mixed), {
        browser: true,
        command: ['npm', 'test', '--', ...mixed],
    });
});

test('WSL runs the script in the worktree without a login shell', () => {
    const { args, input } = wslArguments({
        root: String.raw`C:\my repo`,
        files: ['a.ts', 'src/é.ts'],
        executables: ['.githooks/pre-commit'],
        tests: ['tests/orm.test.ts'],
    });
    assert.deepEqual(args, [
        '--cd',
        String.raw`C:\my repo`,
        '--exec',
        '/bin/bash',
        'scripts/linux-tests.sh',
        '15',
        '21',
        'no-browser',
        'npm',
        'run',
        'test:files',
        '--',
        'tests/orm.test.ts',
    ]);
    assert.equal(
        input.toString('utf8'),
        'a.ts\0src/é.ts\0.githooks/pre-commit\0',
    );
});

test('without WSL, or without a distribution, the message says so', () => {
    assert.throws(
        () => checkWsl('discfolio-no-such-wsl.exe'),
        /needs WSL.*no wsl\.exe/su,
    );
    // Node.js stands in for a wsl.exe that refuses, and prints why.
    assert.throws(
        () => checkWsl(process.execPath, ['--no-such-option']),
        /needs WSL.*no-such-option/su,
    );
    checkWsl(process.execPath, ['--version']);
});

test(
    'elsewhere than on Windows the command names the one to use',
    { skip: process.platform === 'win32' && 'needs another system' },
    () => {
        const run = spawnSync(
            process.execPath,
            ['scripts/linux-tests.mjs', 'tests/health.test.ts'],
            { encoding: 'utf8', windowsHide: true },
        );
        assert.equal(run.status, 1);
        assert.match(run.stderr, /npm run test:files/u);
    },
);
