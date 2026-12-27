import { spawnSync } from 'node:child_process';
import {
    mkdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { lockText, tryLock, unlock } from './lock-file.mjs';
import { listProcesses, pidAlive } from './processes.mjs';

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

/**
 * The text of the record, when it was written, and what it says, if it is
 * complete. The time is read first: a record replaced in between is then taken
 * for older than it is, which `removeStaleRecord` notices.
 */
function lookAtRecord(root) {
    try {
        const writtenAt = statSync(recordPath(root)).mtimeMs;
        const text = readFileSync(recordPath(root), 'utf8');
        return { text, writtenAt, record: parseRecord(text) };
    } catch {
        // Missing, or Windows refuses access while another process removes it.
        return undefined;
    }
}

function parseRecord(text) {
    try {
        const value = JSON.parse(text);
        if (Number.isInteger(value?.pid)) return value;
    } catch {
        // Damaged, or not fully written yet.
    }
    return undefined;
}

/** The recorded demo, or undefined if the record is missing or unreadable. */
export function readRecord(root = process.cwd()) {
    return lookAtRecord(root)?.record;
}

export function writeRecord(record, root = process.cwd(), { flag = 'w' } = {}) {
    mkdirSync(join(root, '.scratch'), { recursive: true });
    writeFileSync(recordPath(root), `${JSON.stringify(record, null, 2)}\n`, {
        flag,
    });
}

export function removeRecord(root = process.cwd()) {
    rmSync(recordPath(root), { force: true });
}

// The file times and process times compared below differ by up to a second on
// Linux, where `ps` works out the start of a process.
const clockToleranceMs = 1000;

/**
 * Whether the process that wrote the record still runs: "gone",
 * "running", or "reused" when its id now belongs to another process. It does
 * not ask the demo's URL, which a demo under load answers too late.
 *
 * The system reuses ids, also for a demo of another checkout, whose command
 * line looks the same. The start time tells them apart: the recorded demo
 * started before it wrote the record, and any process that got its id later
 * started after.
 *
 * @param {{ pid: number }} record
 * @param {number} writtenAt when the record was written
 * @param {import('./processes.mjs').Process[] | undefined} processes
 */
function demoState(record, writtenAt, processes) {
    if (!pidAlive(record.pid)) return 'gone';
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

// Windows refuses access for a moment while another process handles a file.
function isRefusal(error) {
    return ['EPERM', 'EACCES', 'EBUSY'].includes(error?.code);
}

/**
 * Removes a record found to be stale, with a message, unless it has changed
 * since `seen`: another demo may have replaced it with its own. The lock keeps
 * two demos from doing this at once, where one could remove the new record of
 * the other. When it cannot be removed right now, it is left.
 */
function removeStaleRecord(seen, root) {
    const lock = `${recordPath(root)}.takeover`;
    const text = lockText({});
    try {
        if (!tryLock(lock, text).taken) return;
        const now = lookAtRecord(root);
        if (now?.text !== seen.text || now.writtenAt !== seen.writtenAt) return;
        removeRecord(root);
    } catch (error) {
        if (!isRefusal(error)) throw error;
        return;
    } finally {
        unlock(lock, text);
    }
    console.log(
        seen.record
            ? `Removed a stale demo record (process ${seen.record.pid} is no longer its demo).`
            : 'Removed a stale demo record that could not be read.',
    );
}

/**
 * The recorded demo, if it is running. A stale record is removed, with a
 * message, and nothing is killed.
 */
export async function runningDemo(root = process.cwd()) {
    const seen = lookAtRecord(root);
    if (!seen?.record) return undefined;
    if (demoState(seen.record, seen.writtenAt) === 'running')
        return seen.record;
    removeStaleRecord(seen, root);
    return undefined;
}

// A demo writes its record at once, so one that stays incomplete was damaged.
const incompleteForMs = 10_000;
const claimForMs = 30_000;

/**
 * Records a demo that is starting. Returns undefined when `record` is written,
 * and otherwise the demo that is running or starting already, without a `pid`
 * while its record is not fully written. Of demos that start together only one
 * gets the record, because creating it fails when there is one. A stale record
 * is removed first.
 *
 * @param {{ status?: string, pid: number, startedAt?: number }} record
 * @param {string} [root]
 * @returns {Promise<{ status?: string, pid?: number, url?: string } | undefined>}
 */
export async function claimRecord(record, root = process.cwd()) {
    const deadline = Date.now() + claimForMs;
    while (true) {
        try {
            writeRecord(record, root, { flag: 'wx' });
            return undefined;
        } catch (error) {
            if (error?.code !== 'EEXIST' && !isRefusal(error)) throw error;
            // Refused for this long, it is a real problem.
            if (Date.now() > deadline) throw error;
        }
        const seen = lookAtRecord(root);
        if (seen) {
            if (seen.record) {
                if (demoState(seen.record, seen.writtenAt) === 'running')
                    return seen.record;
            } else if (Date.now() - seen.writtenAt < incompleteForMs)
                return { status: 'starting' };
            removeStaleRecord(seen, root);
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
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
    const seen = lookAtRecord(root);
    if (!seen?.record) {
        console.log(`No demo is recorded in ${recordName()}; nothing to stop.`);
        return true;
    }
    const { record, writtenAt } = seen;
    const state = demoState(record, writtenAt, processes);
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
