import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function recordPath(root = process.cwd()) {
    return join(root, '.scratch', 'demo.json');
}

export function readRecord(root = process.cwd()) {
    try {
        const value = JSON.parse(readFileSync(recordPath(root), 'utf8'));
        if (typeof value?.url === 'string' && Number.isInteger(value?.pid))
            return value;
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

/** The recorded demo, if its process is still running (stale records are removed). */
export function runningDemo(root = process.cwd()) {
    const record = readRecord(root);
    if (!record) return undefined;
    if (pidAlive(record.pid)) return record;
    removeRecord(root);
    return undefined;
}

/** Stops the recorded demo's process tree and removes the record. */
export async function stopDemo(root = process.cwd()) {
    const record = readRecord(root);
    if (!record) {
        console.log(
            'No demo is recorded in .scratch/demo.json; nothing to stop.',
        );
        return;
    }
    if (!pidAlive(record.pid)) {
        removeRecord(root);
        console.log(
            `Recorded demo process ${record.pid} is already gone; removed the stale record.`,
        );
        return;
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
    if (record.tempDirectory)
        rmSync(record.tempDirectory, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 200,
        });
    removeRecord(root);
    console.log(
        pidAlive(record.pid)
            ? `Could not stop demo process ${record.pid}.`
            : `Stopped the demo at ${record.url} (process ${record.pid}).`,
    );
}
