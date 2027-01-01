import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const scriptUrl = new URL('../scripts/linux-tests.mjs', import.meta.url);
const {
    changedAppTests,
    checkWsl,
    copiedFiles,
    linuxCommand,
    namedTests,
    wslArguments,
} = (await import(
    scriptUrl.href
)) as typeof import('../scripts/linux-tests.mjs');

/** A repository on a branch `work`, which starts at the only commit of `main`. */
function repository(t: TestContext) {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-linux-changed-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const git = (...args: string[]) =>
        execFileSync(
            'git',
            [
                '-c',
                'user.name=test',
                '-c',
                'user.email=test@example.com',
                ...args,
            ],
            { cwd: root, encoding: 'utf8', stdio: 'pipe', windowsHide: true },
        );
    const write = (name: string, text: string) =>
        writeFileSync(join(root, 'tests', name), text);
    const commit = (message: string) => {
        git('add', '--all');
        git('commit', '--quiet', `--message=${message}`);
    };
    git('init', '--quiet', '--initial-branch=main');
    mkdirSync(join(root, 'tests'));
    for (const name of ['same', 'committed', 'edited', 'staged', 'gone', 'old'])
        write(`${name}-browser.app.test.ts`, `// ${name}\n`);
    write('library.test.ts', '// library\n');
    commit('Start');
    git('checkout', '--quiet', '-b', 'work');
    return { root, git, write, commit };
}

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

test('the changed app tests are those that differ from the merge base with main', (t) => {
    const { root, git, write, commit } = repository(t);
    assert.deepEqual(changedAppTests(root), []);

    write('committed-browser.app.test.ts', '// changed\n');
    write('new-committed-browser.app.test.ts', '// new\n');
    write('library.test.ts', '// changed\n');
    // App tests whose names say nothing of a browser.
    write('browser.app.test.ts', '// new\n');
    write('sheet.app.test.ts', '// new\n');
    commit('Change tests');
    // What changes on main after the branch started is not the branch's.
    git('checkout', '--quiet', 'main');
    write('same-browser.app.test.ts', '// changed on main\n');
    commit('Change on main');
    git('checkout', '--quiet', 'work');

    write('edited-browser.app.test.ts', '// changed\n');
    write('staged-browser.app.test.ts', '// changed\n');
    git('add', 'tests/staged-browser.app.test.ts');
    write('é new-browser.app.test.ts', '// new\n');
    rmSync(join(root, 'tests', 'gone-browser.app.test.ts'));
    git(
        'mv',
        'tests/old-browser.app.test.ts',
        'tests/renamed-browser.app.test.ts',
    );
    assert.deepEqual(changedAppTests(root), [
        'tests/browser.app.test.ts',
        'tests/committed-browser.app.test.ts',
        'tests/edited-browser.app.test.ts',
        'tests/new-committed-browser.app.test.ts',
        'tests/renamed-browser.app.test.ts',
        'tests/sheet.app.test.ts',
        'tests/staged-browser.app.test.ts',
        'tests/é new-browser.app.test.ts',
    ]);
});

test('a run of the changed app tests succeeds and says so when there are none', (t) => {
    const { root } = repository(t);
    const run = (...args: string[]) =>
        spawnSync(process.execPath, [fileURLToPath(scriptUrl), ...args], {
            cwd: root,
            encoding: 'utf8',
            windowsHide: true,
        });
    const none = run('--changed');
    assert.equal(none.status, 0, none.stderr);
    assert.match(none.stdout, /No app test differs from main/u);

    const mixed = run('--changed', 'tests/same-browser.app.test.ts');
    assert.equal(mixed.status, 1);
    assert.match(mixed.stderr, /--changed takes no test files/u);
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
