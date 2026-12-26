import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const reporter = new URL(
    '../scripts/test-timings-reporter.mjs',
    import.meta.url,
).href;

test('a test run records how long each test file took, failing ones too', (context) => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-timings-'));
    context.after(() => rmSync(directory, { recursive: true, force: true }));
    const files = {
        'slow.test.mjs': `import { test } from 'node:test';
test('waits', () => new Promise((resolve) => setTimeout(resolve, 600)));`,
        'failing.test.mjs': `import { test } from 'node:test';
test('fails', () => { throw new Error('expected'); });`,
        'broken.test.mjs': `throw new Error('cannot load');`,
    };
    for (const [name, source] of Object.entries(files))
        writeFileSync(join(directory, name), source);
    const env = { ...process.env };
    // Without this the run would report to the test runner running this test.
    delete env.NODE_TEST_CONTEXT;

    const run = spawnSync(
        process.execPath,
        [
            '--test',
            `--test-reporter=${reporter}`,
            '--test-reporter-destination=stdout',
            ...Object.keys(files),
        ],
        { cwd: directory, env, windowsHide: true },
    );

    assert.equal(run.status, 1);
    const timings = JSON.parse(
        readFileSync(
            join(directory, '.scratch', 'check-logs', 'test-timings.json'),
            'utf8',
        ),
    ) as { file: string; seconds: number; passed: boolean }[];
    assert.deepEqual(
        timings
            .map(({ file, passed }) => ({ file, passed }))
            .toSorted((a, b) => a.file.localeCompare(b.file)),
        [
            { file: 'broken.test.mjs', passed: false },
            { file: 'failing.test.mjs', passed: false },
            { file: 'slow.test.mjs', passed: true },
        ],
    );
    assert.equal(timings[0]?.file, 'slow.test.mjs', 'slowest first');
    assert.ok(timings[0].seconds >= 0.6);
});
