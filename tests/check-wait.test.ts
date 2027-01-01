import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { readUntil } from './support/read-until.ts';

const { waitForRuns } = (await import(
    new URL('../scripts/check-wait.mjs', import.meta.url).href
)) as typeof import('../scripts/check-wait.mjs');

const PASSED = 0;
const FAILED = 1;
const NOT_FINISHED = 2;
const BROKEN_OFF = 3;

/**
 * A repository of its own with the scripts of this one, so that its runs have
 * their own lock, logs and records.
 */
function repository(context: TestContext) {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-check-wait-'));
    /** Stops the runs that a failed test left. */
    const stops: (() => Promise<unknown>)[] = [];
    context.after(async () => {
        // The held test outlives a killed run, and ends by itself.
        write('released', '');
        await Promise.all(stops.map((stop) => stop()));
        rmSync(root, { recursive: true, force: true, maxRetries: 10 });
    });
    // Without these, the runs would count as parts of the run of this test.
    const {
        NODE_TEST_CONTEXT: _context,
        DISCFOLIO_TEST_TURN: _turn,
        GITHUB_ACTIONS: _actions,
        ...env
    } = process.env;
    execFileSync('git', ['init', '--quiet', '--initial-branch=main', root], {
        windowsHide: true,
    });
    for (const path of ['scripts', 'tests/setup', 'tsconfig.json'])
        cpSync(path, join(root, path), { recursive: true });
    const write = (path: string, text: string) =>
        writeFileSync(join(root, path), text);
    write(
        'package.json',
        JSON.stringify({
            type: 'module',
            scripts: {
                lint: 'node --eval ""',
                build: 'node --eval ""',
                test: 'node scripts/run-tests.mjs tests/fake.test.mjs',
            },
        }),
    );
    const lock = join(root, '.git', 'full-check.lock');
    const released = join(root, 'released');
    const started = join(root, 'started');
    return {
        root,
        env,
        write,
        /** Writes the test file that the fake runs run. */
        writeTest: (body: string) =>
            write(
                'tests/fake.test.mjs',
                `import { test } from 'node:test';\n${body}`,
            ),
        /** A test that lasts until `release` is called. */
        writeHeldTest: () =>
            write(
                'tests/fake.test.mjs',
                `import { test } from 'node:test';
import { existsSync, writeFileSync } from 'node:fs';
test('held', async () => {
    writeFileSync(${JSON.stringify(started)}, '');
    while (!existsSync(${JSON.stringify(released)}))
        await new Promise((resolve) => setTimeout(resolve, 20));
});`,
            ),
        testStarted: () =>
            readUntil(async () => existsSync(started), Boolean, 30_000),
        release: () => write('released', ''),
        /** Makes the next runs queue, as behind the run of another worktree. */
        holdTurn: () =>
            writeFileSync(
                lock,
                JSON.stringify({
                    pid: process.pid,
                    id: 'other',
                    worktree: 'C:/other',
                }),
            ),
        endTurn: () => rmSync(lock),
        run: (script: string, ...args: string[]) =>
            spawnSync(process.execPath, [`scripts/${script}`, ...args], {
                cwd: root,
                env,
                encoding: 'utf8',
                windowsHide: true,
            }),
        start: (script: string, ...args: string[]) => {
            const child = spawn(
                process.execPath,
                [`scripts/${script}`, ...args],
                { cwd: root, env, stdio: 'ignore', windowsHide: true },
            );
            const ended = new Promise<number | null>((resolve) =>
                child.on('exit', resolve),
            );
            stops.push(() => {
                child.kill('SIGKILL');
                return ended;
            });
            return { child, ended };
        },
        wait: (options: Parameters<typeof waitForRuns>[0] = {}) =>
            waitForRuns({
                directory: join(root, '.scratch', 'check-logs'),
                pollMs: 20,
                settleMs: 0,
                ...options,
            }),
    };
}

const PASSING = `test('fine', () => {});`;
const FAILING = `test('the shelf is full', () => { throw new Error('expected'); });
test('fine', () => {});`;

test('a check that passed is reported once, without the test run inside it', async (context) => {
    const repo = repository(context);
    repo.writeTest(PASSING);
    const check = repo.run('check.mjs', 'lint', 'test');
    assert.equal(check.status, 0, check.stdout + check.stderr);
    const { code, text } = await repo.wait();
    assert.equal(code, PASSED);
    assert.match(
        text,
        /^npm run check -- lint test passed \(\d+s, ended \d+s ago\)\.$/u,
    );
});

test('a failed check is reported with the checks and tests that failed and the log', async (context) => {
    const repo = repository(context);
    repo.writeTest(FAILING);
    assert.equal(repo.run('check.mjs', 'lint', 'test', 'build').status, 1);
    const { code, text } = await repo.wait();
    assert.equal(code, FAILED);
    const [first = '', second = ''] = text.split('\n');
    assert.match(
        first,
        /^npm run check -- lint test build failed \(\d+s, ended \d+s ago\)\.$/u,
    );
    const log = join('.scratch', 'check-logs', 'test.log');
    assert.ok(second.startsWith('FAIL  test ('), second);
    assert.ok(second.includes(log), second);
    assert.match(text, /✖ the shelf is full/u);
    assert.doesNotMatch(text, /lint \(|build \(|fine/u);
});

test('a failed test run is reported with the tests that failed and a log of its own', async (context) => {
    const repo = repository(context);
    repo.writeTest(FAILING);
    const run = repo.run('run-tests.mjs', 'tests/fake.test.mjs');
    assert.equal(run.status, 1);
    assert.match(run.stdout, /✖ the shelf is full/u, 'it still prints them');
    const { code, text } = await repo.wait();
    assert.equal(code, FAILED);
    assert.match(
        text,
        /^npm run test:files -- tests\/fake\.test\.mjs failed \(/u,
    );
    assert.match(text, /✖ the shelf is full/u);
    const [, log = ''] = /, log (\S+)\)/u.exec(text) ?? [];
    assert.match(readFileSync(join(repo.root, log), 'utf8'), /shelf is full/u);
});

test('a run whose test build fails is reported with the error of the build', async (context) => {
    const repo = repository(context);
    repo.writeTest(PASSING);
    repo.write(
        'setup.mjs',
        `export function globalSetup() {
    throw new Error('The test build failed:\\nbanner\\nType error: no such shelf');
}`,
    );
    const run = repo.run(
        'run-tests.mjs',
        '--test-global-setup=./setup.mjs',
        'tests/fake.test.mjs',
    );
    assert.notEqual(run.status, 0);
    assert.match(run.stdout + run.stderr, /no such shelf/u);
    const { code, text } = await repo.wait();
    assert.equal(code, FAILED);
    assert.match(text, /^npm test -- tests\/fake\.test\.mjs failed \(/u);
    assert.match(text, /no such shelf/u);
});

test('a run that is refused is reported with the reason', async (context) => {
    const repo = repository(context);
    const refused = async (reason: RegExp, script: string, arg: string) => {
        assert.notEqual(repo.run(script, arg).status, 0);
        const { code, text } = await repo.wait();
        assert.equal(code, FAILED);
        assert.match(text, reason);
    };
    await refused(/Unknown checks: tset/u, 'check.mjs', 'tset');
    await refused(
        /npm test -- tests\/a\.app\.test\.ts/u,
        'run-tests.mjs',
        'tests/a.app.test.ts',
    );
    await refused(
        /^npm run test:linux -- --other failed[^]*Not a test file: --other/u,
        'linux-tests.mjs',
        '--other',
    );
});

test('a queued run and then a running one are waited for until the limit', async (context) => {
    const repo = repository(context);
    repo.writeTest(PASSING);
    // The result of this one must not be taken for that of the next.
    assert.equal(
        repo.run('run-tests.mjs', 'tests/fake.test.mjs').status,
        PASSED,
    );
    repo.writeHeldTest();
    repo.holdTurn();
    const { ended } = repo.start('run-tests.mjs', 'tests/fake.test.mjs');
    // The run may not have started yet when the wait does.
    const queued = await repo.wait({ limitMs: 3000, settleMs: 3000 });
    assert.equal(queued.code, NOT_FINISHED);
    assert.match(
        queued.text,
        /^npm run test:files -- tests\/fake\.test\.mjs is still queued .*Run npm run check:wait again\.$/u,
    );

    repo.endTurn();
    assert.ok(await repo.testStarted());
    const running = await repo.wait({ limitMs: 100 });
    assert.equal(running.code, NOT_FINISHED);
    assert.match(
        running.text,
        /^npm run test:files -- tests\/fake\.test\.mjs is still running .*Run npm run check:wait again\.$/u,
    );

    const waiting = repo.wait();
    repo.release();
    assert.equal(await ended, 0);
    const { code, text } = await waiting;
    assert.equal(code, PASSED);
    assert.match(text, /^npm run test:files -- \S+ passed \(/u);
});

test('a killed run is reported as broken off, without the result of the run before it', async (context) => {
    const repo = repository(context);
    repo.writeTest(PASSING);
    assert.equal(repo.run('check.mjs', 'test').status, 0);
    repo.writeHeldTest();
    const { child, ended } = repo.start('run-tests.mjs', 'tests/fake.test.mjs');
    assert.ok(await repo.testStarted());
    const waiting = repo.wait();
    child.kill('SIGKILL');
    await ended;
    const { code, text } = await waiting;
    assert.equal(code, BROKEN_OFF);
    assert.match(
        text,
        /^npm run test:files -- \S+ was broken off: .*\. It has no result\.$/u,
    );
});

for (const [name, script, args] of [
    ['test run', 'run-tests.mjs', ['tests/fake.test.mjs']],
    ['check', 'check.mjs', ['test']],
] as const)
    test(
        `a ${name} stopped by a signal is reported as broken off`,
        {
            skip:
                process.platform === 'win32' &&
                'Windows cannot send a signal to one process',
        },
        async (context) => {
            const repo = repository(context);
            repo.writeHeldTest();
            const { child, ended } = repo.start(script, ...args);
            assert.ok(await repo.testStarted());
            child.kill('SIGTERM');
            assert.equal(await ended, 143);
            assert.equal((await repo.wait()).code, BROKEN_OFF);
        },
    );

test('a process that got the id of a killed run is not waited for', async (context) => {
    const repo = repository(context);
    const runs = join(repo.root, '.scratch', 'check-logs', 'runs');
    mkdirSync(runs, { recursive: true });
    // This process started after the run that the record tells of.
    writeFileSync(
        join(runs, 'killed.jsonl'),
        `${JSON.stringify({
            command: 'npm run check',
            pid: process.pid,
            startedAt: Date.now() - 3_600_000,
        })}\n`,
    );
    const { code, text } = await repo.wait({ limitMs: 60_000 });
    assert.equal(code, BROKEN_OFF);
    assert.match(text, /^npm run check was broken off/u);
});

test('the quick level, which Git hooks run, does not replace the result', async (context) => {
    const repo = repository(context);
    repo.writeTest(FAILING);
    assert.equal(repo.run('check.mjs', 'test').status, 1);
    assert.equal(repo.run('check.mjs', '--quick', 'lint').status, 0);
    const { code, text } = await repo.wait();
    assert.equal(code, FAILED);
    assert.match(text, /^npm run check -- test failed/u);
});

test('a run without any test is reported with the reason', async (context) => {
    const repo = repository(context);
    execFileSync(
        'git',
        [
            '-c',
            'user.name=test',
            '-c',
            'user.email=test@example.com',
            'commit',
            '--quiet',
            '--allow-empty',
            '--message=Start',
        ],
        { cwd: repo.root, windowsHide: true },
    );
    assert.equal(repo.run('linux-tests.mjs', '--changed').status, 0);
    const { code, text } = await repo.wait();
    assert.equal(code, PASSED);
    assert.match(
        text,
        /^npm run test:linux -- --changed passed \(.*\)\. No browser test differs from main, so none was run\.$/u,
    );
});

test('a damaged record counts as none and does not stop later runs', async (context) => {
    const repo = repository(context);
    const runs = join(repo.root, '.scratch', 'check-logs', 'runs');
    mkdirSync(runs, { recursive: true });
    writeFileSync(join(runs, 'damaged.jsonl'), '\0\0\0\n');
    const none = await repo.wait();
    assert.equal(none.code, BROKEN_OFF);
    assert.match(none.text, /^No check or test run/u);

    repo.writeTest(PASSING);
    const check = repo.run('check.mjs', 'test');
    assert.equal(check.status, 0, check.stdout + check.stderr);
    const { code, text } = await repo.wait();
    assert.equal(code, PASSED);
    assert.match(text, /^npm run check -- test passed \(.*\)\.$/u);
});

test('an error of the command itself is not reported as a failed run', (context) => {
    const repo = repository(context);
    const runs = join(repo.root, '.scratch', 'check-logs', 'runs');
    mkdirSync(runs, { recursive: true });
    writeFileSync(
        join(runs, 'going.jsonl'),
        `${JSON.stringify({
            command: 'npm run check',
            pid: process.pid,
            startedAt: Date.now(),
        })}\n`,
    );
    // Without a PATH, the program that lists the processes is not found.
    const { status, stderr } = spawnSync(
        process.execPath,
        ['scripts/check-wait.mjs'],
        {
            cwd: repo.root,
            env: { ...repo.env, PATH: '' },
            encoding: 'utf8',
            windowsHide: true,
        },
    );
    assert.equal(status, BROKEN_OFF, stderr);
    assert.match(stderr, /^npm run check:wait failed: .*ENOENT/u);
});

test('a recorded test run prints only the warnings of its tests', (context) => {
    const repo = repository(context);
    repo.writeTest(PASSING);
    const quiet = repo.run('run-tests.mjs', 'tests/fake.test.mjs');
    assert.equal(quiet.status, 0);
    assert.doesNotMatch(quiet.stdout + quiet.stderr, /Warning/u);

    repo.writeTest(`import { EventEmitter } from 'node:events';
test('leaks', () => {
    const shelf = new EventEmitter();
    for (let i = 0; i < 11; i++) shelf.on('full', () => {});
});`);
    const leaking = repo.run('run-tests.mjs', 'tests/fake.test.mjs');
    assert.equal(leaking.status, 0);
    assert.match(
        leaking.stdout + leaking.stderr,
        /MaxListenersExceededWarning.* 11 full listeners/u,
    );
    const logs = join(repo.root, '.scratch', 'check-logs');
    assert.match(readFileSync(join(logs, 'test-run.log'), 'utf8'), /✔ leaks/u);
    assert.match(
        readFileSync(join(logs, 'test-timings.json'), 'utf8'),
        /"file": "tests\/fake\.test\.mjs"/u,
    );
});

test('runs that overlapped are each reported, and one failure decides', async (context) => {
    const repo = repository(context);
    repo.writeHeldTest();
    const { ended } = repo.start('run-tests.mjs', 'tests/fake.test.mjs');
    assert.ok(await repo.testStarted());
    repo.write(
        'package.json',
        JSON.stringify({ scripts: { build: 'no-such' } }),
    );
    assert.equal(repo.run('check.mjs', 'build').status, 1);
    repo.release();
    assert.equal(await ended, 0);
    const { code, text } = await repo.wait();
    assert.equal(code, FAILED);
    assert.match(text, /^npm run test:files -- \S+ passed/mu);
    assert.match(text, /^npm run check -- build failed/mu);
});

test('the command prints the result and exits with its code', (context) => {
    const repo = repository(context);
    const none = repo.run('check-wait.mjs');
    assert.equal(none.status, BROKEN_OFF);
    assert.match(none.stdout, /^No check or test run/u);
    repo.writeTest(FAILING);
    repo.run('check.mjs', 'test');
    const failed = repo.run('check-wait.mjs');
    assert.equal(failed.status, FAILED);
    assert.match(failed.stdout, /^npm run check -- test failed/u);
});
