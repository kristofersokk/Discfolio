import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
    existsSync,
    mkdtempSync,
    rmSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

const {
    pidAlive,
    readRecord,
    recordPath,
    removeRecord,
    runningDemo,
    stopDemo,
    writeRecord,
} = (await import(
    new URL('../scripts/demo-record.mjs', import.meta.url).href
)) as typeof import('../scripts/demo-record.mjs');
const { parsePsOutput } = (await import(
    new URL('../scripts/processes.mjs', import.meta.url).href
)) as typeof import('../scripts/processes.mjs');

test('a demo with a build name of its own keeps its own record', (context) => {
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
    writeRecord({ pid: 2 }, root);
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
