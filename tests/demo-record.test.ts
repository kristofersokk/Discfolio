import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { readRecord, recordPath, removeRecord, writeRecord } = (await import(
    new URL('../scripts/demo-record.mjs', import.meta.url).href
)) as typeof import('../scripts/demo-record.mjs');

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
