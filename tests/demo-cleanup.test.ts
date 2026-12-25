import assert from 'node:assert/strict';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { demoPidFile, removeOldDemoFolders } = (await import(
    new URL('../scripts/demo-cleanup.mjs', import.meta.url).href
)) as typeof import('../scripts/demo-cleanup.mjs');

const day = 24 * 60 * 60 * 1000;

function folder(root: string, name: string, ageMs: number, pid?: number) {
    const path = join(root, name);
    mkdirSync(path);
    if (pid !== undefined) writeFileSync(join(path, demoPidFile), String(pid));
    const time = new Date(Date.now() - ageMs);
    utimesSync(path, time, time);
    return path;
}

test('removes demo folders older than a day, keeping new, kept and unrelated ones', () => {
    const root = mkdtempSync(join(tmpdir(), 'demo-cleanup-test-'));
    try {
        const old = folder(root, 'discfolio-demo-mode-old', 2 * day);
        const fresh = folder(root, 'discfolio-demo-mode-new', day / 2);
        const running = folder(root, 'discfolio-demo-mode-running', 3 * day);
        const other = folder(root, 'something-else', 3 * day);

        const removed = removeOldDemoFolders({ tempRoot: root, keep: running });

        assert.deepEqual(removed, [old]);
        assert.equal(existsSync(old), false);
        assert.equal(existsSync(fresh), true);
        assert.equal(existsSync(running), true);
        assert.equal(existsSync(other), true);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a missing temp folder is not an error', () => {
    assert.deepEqual(
        removeOldDemoFolders({ tempRoot: join(tmpdir(), 'no-such-dir-xyz') }),
        [],
    );
});

test('keeps old demo folders whose demo process is still running, from any checkout', () => {
    const root = mkdtempSync(join(tmpdir(), 'demo-cleanup-test-'));
    try {
        const live = folder(
            root,
            'discfolio-demo-mode-live',
            3 * day,
            process.pid,
        );
        const dead = folder(root, 'discfolio-demo-mode-dead', 3 * day, 2 ** 30);

        const removed = removeOldDemoFolders({ tempRoot: root });

        assert.deepEqual(removed, [dead]);
        assert.equal(existsSync(live), true);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
