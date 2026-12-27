import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { readUntil } from './support/read-until.ts';

const { appTestsWithoutBuild, testConcurrency } = (await import(
    new URL('../scripts/run-tests.mjs', import.meta.url).href
)) as typeof import('../scripts/run-tests.mjs');

const { pidAlive } = (await import(
    new URL('../scripts/processes.mjs', import.meta.url).href
)) as typeof import('../scripts/processes.mjs');

test('half the cores run test files by default, from one file to six', () => {
    assert.equal(testConcurrency({}, 64), 6);
    assert.equal(testConcurrency({}, 16), 6);
    assert.equal(testConcurrency({}, 12), 6);
    assert.equal(testConcurrency({}, 8), 4);
    assert.equal(testConcurrency({}, 5), 2);
    assert.equal(testConcurrency({}, 1), 1);
});

test('DISCFOLIO_TEST_CONCURRENCY sets the number of test files at once', () => {
    const at = (value: string) =>
        testConcurrency({ DISCFOLIO_TEST_CONCURRENCY: value }, 16);
    assert.equal(at('1'), 1);
    assert.equal(at('20'), 20);
    assert.equal(at(''), 6);
});

test('a limit that is not a whole number of at least 1 is refused', () => {
    for (const value of ['0', '-2', '1.5', 'all'])
        assert.throws(
            () => testConcurrency({ DISCFOLIO_TEST_CONCURRENCY: value }, 16),
            /DISCFOLIO_TEST_CONCURRENCY/u,
            value,
        );
});

test('app test files named for a run without the test build are found', () => {
    const app = 'tests/browser.app.test.ts';
    assert.deepEqual(appTestsWithoutBuild(['tests/health.test.ts', app]), [
        app,
    ]);
    assert.deepEqual(appTestsWithoutBuild(['tests/**/!(*.app).test.ts']), []);
    assert.deepEqual(
        appTestsWithoutBuild(['--test-global-setup=./setup.mjs', app]),
        [],
    );
});

test('a run of an app test without the test build is refused at once', () => {
    const result = spawnSync(
        process.execPath,
        ['scripts/run-tests.mjs', 'tests/browser.app.test.ts'],
        { windowsHide: true, encoding: 'utf8', timeout: 30_000 },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /npm test -- tests\/browser\.app\.test\.ts/u);
});

/**
 * A Git folder of its own for the lock, so that these runs never touch the turn
 * of the real ones, and a test file that notes who holds the lock.
 */
function scratchRun(context: TestContext, body = '') {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-run-tests-'));
    context.after(() =>
        rmSync(directory, { recursive: true, force: true, maxRetries: 5 }),
    );
    execFileSync('git', ['init', '--quiet', directory], { windowsHide: true });
    const lock = join(directory, '.git', 'full-check.lock');
    const noted = (name: string) => join(directory, `${name}.json`);
    const noteHolder = (name: string) => `
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const lock = ${JSON.stringify(lock)};
const holder = existsSync(lock) ? JSON.parse(readFileSync(lock, 'utf8')).pid : 0;
writeFileSync(${JSON.stringify(noted(name))}, JSON.stringify({ holder, pid: process.pid }));
`;
    const setupFile = join(directory, 'setup.mjs');
    writeFileSync(setupFile, noteHolder('setup'));
    const testFile = join(directory, 'noted.test.mjs').replaceAll('\\', '/');
    writeFileSync(testFile, `${noteHolder('test')}${body}`);
    // Without this, Node.js takes the run for a part of this one and skips it.
    const { NODE_TEST_CONTEXT: _, ...env } = process.env;
    return {
        directory,
        lock,
        args: [
            'scripts/run-tests.mjs',
            `--test-global-setup=${setupFile}`,
            testFile,
        ],
        env: { ...env, GIT_DIR: join(directory, '.git') },
        note: (name: 'setup' | 'test') =>
            JSON.parse(readFileSync(noted(name), 'utf8')) as {
                holder: number;
                pid: number;
            },
        started: () => existsSync(noted('test')),
        locks: () =>
            readdirSync(join(directory, '.git')).filter((name) =>
                name.startsWith('full-check.lock'),
            ),
    };
}

test('a run waits for the turn of another process before its build and tests', async (context) => {
    const run = scratchRun(context);
    writeFileSync(
        run.lock,
        JSON.stringify({ pid: process.pid, id: 'other', worktree: 'C:/other' }),
    );
    const child = spawn(process.execPath, run.args, {
        env: run.env,
        stdio: ['ignore', 'pipe', 'inherit'],
        windowsHide: true,
    });
    const ended = new Promise((resolve) => child.on('close', resolve));
    let output = '';
    child.stdout.on('data', (data) => {
        output += data;
        if (output.includes('wait ')) rmSync(run.lock, { force: true });
    });
    assert.equal(await ended, 0, output);
    assert.ok(
        output.startsWith(
            `wait  for the checks running in C:/other (process ${process.pid})`,
        ),
        output,
    );
    assert.equal(run.note('setup').holder, child.pid);
    assert.equal(run.note('test').holder, child.pid);
    assert.deepEqual(run.locks(), []);
});

test('the tests of a full check do not wait for the check itself', (context) => {
    const run = scratchRun(context);
    const check = join(run.directory, 'check.mjs');
    const runner = new URL('../scripts/check-runner.mjs', import.meta.url).href;
    writeFileSync(
        check,
        `import { spawnSync } from 'node:child_process';
import { takeTurn } from ${JSON.stringify(runner)};
await takeTurn(['test'], {
    directory: ${JSON.stringify(join(run.directory, '.git'))},
    worktree: 'check',
    print: () => {},
});
const tests = spawnSync(process.execPath, ${JSON.stringify(run.args)}, { stdio: 'inherit', windowsHide: true });
console.log('check ' + process.pid);
process.exit(tests.status ?? 1);
`,
    );
    const result = spawnSync(process.execPath, [check], {
        env: run.env,
        encoding: 'utf8',
        timeout: 20_000,
        windowsHide: true,
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.doesNotMatch(result.stdout, /^wait /mu);
    assert.match(
        result.stdout,
        new RegExp(`^check ${run.note('test').holder}$`, 'mu'),
        'the check keeps its turn',
    );
    assert.deepEqual(run.locks(), []);
});

test('a run whose tests fail ends its turn', (context) => {
    const run = scratchRun(context, `throw new Error('broken');`);
    const result = spawnSync(process.execPath, run.args, {
        env: run.env,
        encoding: 'utf8',
        windowsHide: true,
    });
    assert.equal(result.status, 1);
    assert.notEqual(run.note('test').holder, 0, 'it had the turn');
    assert.deepEqual(run.locks(), []);
});

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
    test(
        `a run stopped by ${signal} stops its tests and ends its turn`,
        {
            skip:
                process.platform === 'win32' &&
                'Windows cannot send a signal to one process',
        },
        async (context) => {
            const run = scratchRun(context, `setInterval(() => {}, 1000);`);
            const child = spawn(process.execPath, run.args, {
                env: run.env,
                stdio: 'ignore',
                detached: true,
                windowsHide: true,
            });
            const ended = new Promise((resolve) => child.on('close', resolve));
            const { pid } = child;
            assert.ok(pid);
            context.after(() => {
                // After a failure the group still runs, and would hold up this file.
                try {
                    process.kill(-pid, 'SIGKILL');
                } catch {
                    // It has ended.
                }
            });
            assert.ok(await readUntil(async () => run.started(), Boolean));
            assert.equal(run.note('test').holder, pid);
            // Ctrl+C reaches the whole group, the other signals only the run.
            process.kill(signal === 'SIGINT' ? -pid : pid, signal);
            assert.notEqual(await ended, 0);
            assert.deepEqual(run.locks(), []);
            assert.equal(
                await readUntil(
                    async () => pidAlive(run.note('test').pid),
                    (alive) => !alive,
                ),
                false,
                'the test process has ended',
            );
        },
    );

test('each test process has a config directory of its own, removed when it exits', () => {
    // The second process inherits the first one's settings, as test processes
    // inherit the runner's.
    const start = (env: NodeJS.ProcessEnv) => {
        const result = spawnSync(
            process.execPath,
            [
                '--import',
                './tests/setup/isolate-local-state.mjs',
                '--eval',
                `const directory = process.env.DISCFOLIO_CONFIG_DIR;
                console.log(JSON.stringify({ directory, existed: require('node:fs').existsSync(directory) }));`,
            ],
            { windowsHide: true, encoding: 'utf8', env },
        );
        assert.equal(result.status, 0, result.stderr);
        return JSON.parse(result.stdout) as {
            directory: string;
            existed: boolean;
        };
    };
    const first = start(process.env);
    const second = start({
        ...process.env,
        DISCFOLIO_CONFIG_DIR: first.directory,
    });
    const own = process.env.DISCFOLIO_CONFIG_DIR;
    assert.equal(
        new Set([own, first.directory, second.directory]).size,
        3,
        'three processes, three directories',
    );
    for (const { directory, existed } of [first, second]) {
        assert.equal(existed, true);
        assert.equal(existsSync(directory), false);
    }
});
