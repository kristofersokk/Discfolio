import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const {
    claimRecord,
    readRecord,
    recordPath,
    removeRecord,
    runningDemo,
    stopDemo,
    writeRecord,
} = (await import(
    new URL('../scripts/demo-record.mjs', import.meta.url).href
)) as typeof import('../scripts/demo-record.mjs');
const { parsePsOutput, pidAlive } = (await import(
    new URL('../scripts/processes.mjs', import.meta.url).href
)) as typeof import('../scripts/processes.mjs');

test('a demo with a build name of its own keeps its own record', async (context) => {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-demo-record-'));
    const previous = process.env.DISCFOLIO_NEXT_DIST_DIR;
    context.after(() => {
        if (previous === undefined) delete process.env.DISCFOLIO_NEXT_DIST_DIR;
        else process.env.DISCFOLIO_NEXT_DIST_DIR = previous;
        rmSync(root, { recursive: true, force: true });
    });
    delete process.env.DISCFOLIO_NEXT_DIST_DIR;
    writeRecord({ pid: 1 }, root);
    assert.ok(existsSync(join(root, '.scratch', 'demo.json')));

    process.env.DISCFOLIO_NEXT_DIST_DIR = 'demo-other';
    assert.equal(recordPath(root), join(root, '.scratch', 'demo-other.json'));
    assert.equal(readRecord(root), undefined);
    assert.equal(await claimRecord({ pid: 2 }, root), undefined);
    assert.equal(readRecord(root)?.pid, 2);
    removeRecord(root);

    delete process.env.DISCFOLIO_NEXT_DIST_DIR;
    assert.equal(readRecord(root)?.pid, 1);
});

/**
 * A folder with the record of a process that runs `script`, which like a demo
 * under load never answers at its URL.
 */
async function recordedProcess(context: TestContext, script: string) {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-demo-record-'));
    writeFileSync(
        join(root, script),
        `import { createServer } from 'node:http';
createServer(() => {}).listen(0, '127.0.0.1', function () { console.log(this.address().port); });`,
    );
    const child = spawn(process.execPath, [script], {
        cwd: root,
        stdio: ['ignore', 'pipe', 'inherit'],
        windowsHide: true,
    });
    const exited = once(child, 'exit');
    context.after(async () => {
        child.kill();
        await exited;
        rmSync(root, { recursive: true, force: true });
    });
    const [port] = (await once(child.stdout, 'data')) as [Buffer];
    const pid = child.pid ?? 0;
    writeRecord(
        {
            status: 'ready',
            pid,
            url: `http://127.0.0.1:${String(port).trim()}/demo`,
        },
        root,
    );
    return { root, pid };
}

test('a demo that does not answer still counts as running and is stopped', async (context) => {
    const { root, pid } = await recordedProcess(context, 'demo-mode.mjs');
    assert.equal((await runningDemo(root))?.pid, pid);
    assert.equal(await stopDemo(root), true);
    assert.equal(pidAlive(pid), false);
    assert.equal(readRecord(root), undefined);
});

test('a process that took over the id of a dead demo is not stopped', async (context) => {
    const { root, pid } = await recordedProcess(context, 'other.mjs');
    assert.equal(await stopDemo(root), true);
    assert.equal(pidAlive(pid), true);
    assert.equal(readRecord(root)?.pid, pid, 'the record is kept');
    assert.equal(await runningDemo(root), undefined);
    assert.equal(pidAlive(pid), true);
});

test('a demo of another folder that took over the id is not stopped', async (context) => {
    const { root, pid } = await recordedProcess(context, 'demo-mode.mjs');
    // The recorded demo wrote its record a minute before this one started.
    const earlier = Date.now() / 1000 - 60;
    utimesSync(recordPath(root), earlier, earlier);
    assert.equal(await stopDemo(root), true);
    assert.equal(pidAlive(pid), true);
    assert.equal(readRecord(root)?.pid, pid, 'the record is kept');
    assert.equal(await runningDemo(root), undefined);
});

test('a demo whose start time ps shows unreadably is not stopped', async (context) => {
    const { root, pid } = await recordedProcess(context, 'demo-mode.mjs');
    const processes = parsePsOutput(
        `${pid} 1 Sat Dec 26 25:61:61 2026 node scripts/demo-mode.mjs\n`,
    );
    assert.equal(processes[0]?.commandLine, 'node scripts/demo-mode.mjs');
    assert.equal(await stopDemo(root, { processes }), true);
    assert.equal(pidAlive(pid), true);
    assert.equal(readRecord(root)?.pid, pid, 'the record is kept');
});

/** A folder whose record is `text`, written `age` seconds ago. */
function folderWithRecord(context: TestContext, text?: string, age = 0) {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-demo-record-'));
    context.after(() =>
        rmSync(root, { recursive: true, force: true, maxRetries: 5 }),
    );
    mkdirSync(join(root, '.scratch'));
    if (text !== undefined) {
        writeFileSync(recordPath(root), text);
        const writtenAt = Date.now() / 1000 - age;
        utimesSync(recordPath(root), writtenAt, writtenAt);
    }
    return root;
}

const starting = { status: 'starting', pid: process.pid };

/** Starts demos that only claim the record of `root`, all at the same time. */
async function claimTogether(root: string) {
    writeFileSync(
        join(root, 'demo-mode.mjs'),
        `import { existsSync } from 'node:fs';
const { claimRecord } = await import(process.argv[2]);
console.log('ready');
while (!existsSync('go')) await new Promise((resolve) => setTimeout(resolve, 5));
console.log = () => {};
const other = await claimRecord({ status: 'starting', pid: process.pid }, process.cwd());
process.stdout.write(other ? 'gave way\\n' : 'claimed\\n');
setTimeout(() => {}, 60_000);`,
    );
    const demos = [1, 2, 3, 4].map(() => {
        const child = spawn(
            process.execPath,
            [
                'demo-mode.mjs',
                new URL('../scripts/demo-record.mjs', import.meta.url).href,
            ],
            {
                cwd: root,
                stdio: ['ignore', 'pipe', 'inherit'],
                windowsHide: true,
            },
        );
        return {
            child,
            exited: once(child, 'exit'),
            lines: createInterface(child.stdout),
        };
    });
    const nextLines = () =>
        Promise.all(
            demos.map(async ({ lines, exited }) => {
                const [line] = (await Promise.race([
                    once(lines, 'line'),
                    exited,
                ])) as unknown[];
                return line;
            }),
        );
    try {
        const ready = await nextLines();
        assert.deepEqual(new Set(ready), new Set(['ready']));
        const results = nextLines();
        writeFileSync(join(root, 'go'), '');
        const lines = await results;
        assert.ok(
            lines.every((line) => /^(?:claimed|gave way)$/u.test(`${line}`)),
        );
        return demos
            .filter((_, index) => lines[index] === 'claimed')
            .map(({ child }) => child.pid);
    } finally {
        for (const { child } of demos) child.kill();
        await Promise.all(demos.map(({ exited }) => exited));
    }
}

test('of demos started together only one gets the record', async (context) => {
    const root = folderWithRecord(context);
    const claimed = await claimTogether(root);
    assert.equal(claimed.length, 1);
    assert.equal(readRecord(root)?.pid, claimed[0]);
});

test('of demos that find a stale record together only one gets it', async (context) => {
    // This process is not a demo, which takes a list of processes to find out,
    // so the others look before the first one has its record.
    const root = folderWithRecord(context, JSON.stringify(starting));
    const claimed = await claimTogether(root);
    assert.equal(claimed.length, 1);
    assert.equal(readRecord(root)?.pid, claimed[0]);
});

test('a record that is not fully written yet belongs to a demo that is starting', async (context) => {
    for (const text of ['', '{\n  "status": "star']) {
        const root = folderWithRecord(context, text);
        assert.deepEqual(await claimRecord(starting, root), {
            status: 'starting',
        });
        assert.equal(readFileSync(recordPath(root), 'utf8'), text);
    }
});

test('a stale record is removed and the demo gets its own', async (context) => {
    for (const root of [
        folderWithRecord(context, '{ "status": "star', 60),
        folderWithRecord(context, JSON.stringify(starting), 60),
        folderWithRecord(context, '{ "pid": 2147483646 }'),
    ]) {
        const own = { ...starting, startedAt: 1 };
        assert.equal(await claimRecord(own, root), undefined);
        assert.deepEqual(readRecord(root), own);
    }
});

test('a running demo keeps its record', async (context) => {
    const { root, pid } = await recordedProcess(context, 'demo-mode.mjs');
    assert.equal((await claimRecord(starting, root))?.pid, pid);
    assert.equal(readRecord(root)?.pid, pid);
});

test('npm run demo gives way to a demo that is still writing its record, before it cleans up', (context) => {
    const root = folderWithRecord(context, '');
    const oldFolder = join(root, 'discfolio-demo-old');
    mkdirSync(oldFolder);
    utimesSync(oldFolder, 1, 1);
    const env = { ...process.env, TMPDIR: root, TEMP: root, TMP: root };
    delete (env as NodeJS.ProcessEnv).DISCFOLIO_NEXT_DIST_DIR;
    const result = spawnSync(
        process.execPath,
        [fileURLToPath(new URL('../scripts/demo-mode.mjs', import.meta.url))],
        {
            cwd: root,
            env,
            encoding: 'utf8',
            timeout: 60_000,
            windowsHide: true,
        },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /A demo is still starting; wait for it/u);
    assert.ok(existsSync(oldFolder));
});
