import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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

const startingGraceMs = 5 * 60_000;

/** True when `record.url` answers a request within a short timeout. */
async function answers(url) {
    try {
        await fetch(url, { signal: AbortSignal.timeout(3000) });
        return true;
    } catch {
        return false;
    }
}

/**
 * Whether the record describes a live demo: its process is alive and, once the
 * demo is ready, its URL answers. A record that only says "starting" counts
 * while its process is alive and it is recent.
 */
async function isLive(record) {
    if (!pidAlive(record.pid)) return false;
    if (record.status === 'starting' || !record.url)
        return Date.now() - (record.startedAt ?? 0) < startingGraceMs;
    return answers(record.url);
}

/**
 * The recorded demo, if it is live (see isLive). A stale record is removed,
 * with a message, and nothing is killed.
 */
export async function runningDemo(root = process.cwd()) {
    const record = readRecord(root);
    if (!record) return undefined;
    if (await isLive(record)) return record;
    removeRecord(root);
    console.log(
        `Removed a stale demo record (process ${record.pid} is not serving ${record.url ?? 'a demo'}).`,
    );
    return undefined;
}

/**
 * Stops the recorded demo's process tree and removes the record. Returns false
 * (keeping the record and temporary directory) when the demo could not be stopped.
 */
export async function stopDemo(root = process.cwd()) {
    const record = readRecord(root);
    if (!record) {
        console.log(`No demo is recorded in ${recordName()}; nothing to stop.`);
        return true;
    }
    if (!(await isLive(record))) {
        removeRecord(root);
        console.log(
            `Recorded demo process ${record.pid} is not serving a demo; removed the stale record without stopping anything.`,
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
