import { spawnSync } from 'node:child_process';
import {
    mkdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { listProcesses } from './processes.mjs';

/**
 * The record is named after the demo's build, `demo` unless
 * DISCFOLIO_NEXT_DIST_DIR names another, because a build folder serves one demo
 * at a time. Tests name their own builds, so they never meet `npm run demo`.
 */
export function recordName() {
    return `.scratch/${process.env.DISCFOLIO_NEXT_DIST_DIR || 'demo'}.json`;
}

export function recordPath(root = process.cwd()) {
    return join(root, recordName());
}

export function readRecord(root = process.cwd()) {
    try {
        const value = JSON.parse(readFileSync(recordPath(root), 'utf8'));
        if (Number.isInteger(value?.pid)) return value;
    } catch {
        // Missing or unreadable record: no demo is recorded.
    }
    return undefined;
}

export function writeRecord(record, root = process.cwd()) {
    mkdirSync(join(root, '.scratch'), { recursive: true });
    writeFileSync(recordPath(root), `${JSON.stringify(record, null, 2)}\n`);
}

export function removeRecord(root = process.cwd()) {
    rmSync(recordPath(root), { force: true });
}

export function pidAlive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error?.code === 'EPERM';
    }
}

// The file times and process times compared below differ by up to a second on
// Linux, where `ps` works out the start of a process.
const clockToleranceMs = 1000;

/**
 * Whether the process that wrote the record in `root` still runs: "gone",
 * "running", or "reused" when its id now belongs to another process. It does
 * not ask the demo's URL, which a demo under load answers too late.
 *
 * The system reuses ids, also for a demo of another checkout, whose command
 * line looks the same. The start time tells them apart: the recorded demo
 * started before it wrote the record, and any process that got its id later
 * started after.
 *
 * @param {{ pid: number }} record
 * @param {string} root
 * @param {import('./processes.mjs').Process[] | undefined} processes
 */
function demoState(record, root, processes) {
    if (!pidAlive(record.pid)) return 'gone';
    const writtenAt = statSync(recordPath(root)).mtimeMs;
    const found = (processes ?? listProcesses()).find(
        ({ pid }) => pid === record.pid,
    );
    const isDemo =
        /(?:^|[\s"'\\/])demo-mode\.mjs(?=$|[\s"'])/u.test(
            found?.commandLine ?? '',
        ) &&
        found?.startedAt !== undefined &&
        found.startedAt <= writtenAt + clockToleranceMs;
    return isDemo ? 'running' : 'reused';
}

/**
 * The recorded demo, if it is running. A stale record is removed, with a
 * message, and nothing is killed.
 */
export async function runningDemo(root = process.cwd()) {
    const record = readRecord(root);
    if (!record) return undefined;
    if (demoState(record, root) === 'running') return record;
    removeRecord(root);
    console.log(
        `Removed a stale demo record (process ${record.pid} is no longer its demo).`,
    );
    return undefined;
}

/**
 * Stops the recorded demo's process tree and removes the record. Returns false
 * when the demo could not be stopped. The record is kept as long as a process
 * has its id, also when that is not the demo, which is then left alone.
 *
 * @param {string} [root]
 * @param {{ processes?: import('./processes.mjs').Process[] }} [options]
 *   `processes` is the process list, if the caller has read it already.
 */
export async function stopDemo(root = process.cwd(), { processes } = {}) {
    const record = readRecord(root);
    if (!record) {
        console.log(`No demo is recorded in ${recordName()}; nothing to stop.`);
        return true;
    }
    const state = demoState(record, root, processes);
    if (state === 'gone') {
        removeRecord(root);
        console.log(
            `Recorded demo process ${record.pid} is gone; removed the stale record without stopping anything.`,
        );
        return true;
    }
    if (state === 'reused') {
        console.log(
            `Process ${record.pid} is not the recorded demo but one that got its id later; stopped nothing and kept the record.`,
        );
        return true;
    }
    if (process.platform === 'win32') {
        spawnSync('taskkill', ['/pid', String(record.pid), '/T', '/F'], {
            stdio: 'ignore',
            windowsHide: true,
        });
    } else {
        // SIGTERM lets the demo stop its server and clean up after itself.
        process.kill(record.pid, 'SIGTERM');
    }
    const deadline = Date.now() + 15_000;
    while (pidAlive(record.pid) && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 100));
    if (pidAlive(record.pid)) {
        console.error(
            `Could not stop demo process ${record.pid}; the record and temporary directory are kept.`,
        );
        return false;
    }
    if (record.tempDirectory)
        rmSync(record.tempDirectory, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 200,
        });
    removeRecord(root);
    console.log(
        `Stopped the demo${record.url ? ` at ${record.url}` : ''} (process ${record.pid}).`,
    );
    return true;
}
