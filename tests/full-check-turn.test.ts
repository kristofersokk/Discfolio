import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

const runnerUrl = new URL('../scripts/check-runner.mjs', import.meta.url).href;
const { levelChecks, takeTurn } = (await import(
    runnerUrl
)) as typeof import('../scripts/check-runner.mjs');

const full = levelChecks('full');

function lockDirectory(context: TestContext) {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-turn-'));
    context.after(() => rmSync(directory, { recursive: true, force: true }));
    return directory;
}

/** Asks for a turn, collecting the printed lines. */
function ask(directory: string, worktree: string, names = full) {
    const lines: string[] = [];
    const turn = { taken: false };
    const release = takeTurn(names, {
        directory,
        worktree,
        print: (line) => lines.push(line),
        pollMs: 10,
        // Each run asks for itself, not as a part of the one before it.
        env: {},
    }).then((value) => {
        turn.taken = true;
        return value;
    });
    return { lines, turn, release };
}

/** A script that takes a turn in `directory` and then runs `body`. */
function turnScript(directory: string, name: string, body: string) {
    const path = join(directory, name);
    writeFileSync(
        path,
        `import { mkdirSync, rmdirSync } from 'node:fs';
import { takeTurn } from ${JSON.stringify(runnerUrl)};
const release = await takeTurn(['test'], {
    directory: ${JSON.stringify(directory)},
    worktree: ${JSON.stringify(name)},
    print: () => {},
    pollMs: 5,
});
${body}
`,
    );
    return path;
}

/** Leaves the lock of a run that was killed before it could remove it. */
function leaveStaleLock(directory: string) {
    const script = turnScript(
        directory,
        'killed.mjs',
        `process.kill(process.pid, 'SIGKILL');`,
    );
    spawnSync(process.execPath, [script], { windowsHide: true });
    rmSync(script);
    assert.equal(readdirSync(directory).length, 1, 'the lock is left behind');
}

test('a second run with the tests waits for the first and names its worktree once', async (context) => {
    const directory = lockDirectory(context);
    const releaseFirst = await ask(directory, 'C:/trees/first').release;
    const second = ask(directory, 'C:/trees/second', ['lint', 'test']);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(second.turn.taken, false);
    assert.equal(second.lines.length, 1);
    assert.match(second.lines[0] ?? '', /C:\/trees\/first/u);
    releaseFirst();
    (await second.release)();
    assert.deepEqual(readdirSync(directory), []);
});

test('a waiting run names the next holder too, also one in the same worktree', async (context) => {
    const directory = lockDirectory(context);
    const path = join(directory, 'full-check.lock');
    const hold = (id: string, pid: number) =>
        writeFileSync(path, JSON.stringify({ pid, id, worktree: 'same' }));
    hold('a', process.pid);
    const waiting = ask(directory, 'waiting');
    await new Promise((resolve) => setTimeout(resolve, 100));
    hold('b', process.ppid);
    await new Promise((resolve) => setTimeout(resolve, 100));
    rmSync(path);
    (await waiting.release)();
    assert.deepEqual(waiting.lines, [
        `wait  for the checks running in same (process ${process.pid})`,
        `wait  for the checks running in same (process ${process.ppid})`,
    ]);
});

test('runs without the tests do not wait and take no lock', async (context) => {
    const directory = lockDirectory(context);
    const release = await ask(directory, 'first').release;
    const held = readdirSync(directory);
    for (const names of [levelChecks('quick'), ['lint', 'build']]) {
        const other = ask(directory, 'other', names);
        (await other.release)();
        assert.deepEqual(other.lines, []);
    }
    assert.deepEqual(readdirSync(directory), held);
    release();
});

test('the lock of a run that was killed is taken over without waiting', async (context) => {
    const directory = lockDirectory(context);
    leaveStaleLock(directory);
    const next = ask(directory, 'next');
    const release = await next.release;
    assert.deepEqual(next.lines, []);
    const [lock, ...others] = readdirSync(directory);
    assert.deepEqual(others, []);
    const held = JSON.parse(readFileSync(join(directory, lock ?? ''), 'utf8'));
    assert.equal(held.pid, process.pid);
    assert.equal(held.worktree, 'next');
    release();
    assert.deepEqual(readdirSync(directory), []);
});

test('a lock that cannot be read as a run is taken over', async (context) => {
    const directory = lockDirectory(context);
    leaveStaleLock(directory);
    const [lock = ''] = readdirSync(directory);
    writeFileSync(join(directory, lock), '');
    (await ask(directory, 'next').release)();
    assert.deepEqual(readdirSync(directory), []);
});

test('releasing twice does not remove the lock of the next run', async (context) => {
    const directory = lockDirectory(context);
    const releaseFirst = await ask(directory, 'first').release;
    releaseFirst();
    const releaseSecond = await ask(directory, 'second').release;
    releaseFirst();
    assert.equal(readdirSync(directory).length, 1);
    releaseSecond();
});

for (const [ending, body, code] of [
    ['fails', `process.exit(1);`, 1],
    ['throws', `throw new Error('broken');`, 1],
    ['is interrupted', `process.emit('SIGINT', 'SIGINT');`, 130],
    ['is terminated', `process.emit('SIGTERM', 'SIGTERM');`, 143],
] as const)
    test(`the lock is removed when the run ${ending}`, (context) => {
        const directory = lockDirectory(context);
        const script = turnScript(
            directory,
            'run.mjs',
            `import { readdirSync } from 'node:fs';
console.log(readdirSync(${JSON.stringify(directory)}).length);
${body}`,
        );
        const run = spawnSync(process.execPath, [script], {
            encoding: 'utf8',
            windowsHide: true,
        });
        assert.equal(run.stdout.trim(), '2', 'the script and its lock');
        assert.equal(run.status, code);
        assert.deepEqual(readdirSync(directory), ['run.mjs']);
    });

test('runs that wait at once take turns one at a time, also over stale locks', async (context) => {
    const directory = lockDirectory(context);
    leaveStaleLock(directory);
    // Half of the runs die holding the lock, so that the rest race to take
    // over one stale lock after another. Making the folder fails, and with it
    // the run, when two hold the lock.
    const runs = Array.from({ length: 12 }, (_, index) => {
        const script = turnScript(
            directory,
            `run-${index}.mjs`,
            `mkdirSync(${JSON.stringify(join(directory, 'busy'))});
await new Promise((resolve) => setTimeout(resolve, 20));
rmdirSync(${JSON.stringify(join(directory, 'busy'))});
console.log('had its turn');
${index % 2 === 0 ? 'release();' : `process.kill(process.pid, 'SIGKILL');`}`,
        );
        const child = spawn(process.execPath, [script], {
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
        });
        let output = '';
        child.stdout.on('data', (data) => (output += data));
        child.stderr.on('data', (data) => (output += data));
        return new Promise<string>((resolve) =>
            child.on('close', () => resolve(output.trim())),
        );
    });
    assert.deepEqual(
        await Promise.all(runs),
        runs.map(() => 'had its turn'),
    );
});
