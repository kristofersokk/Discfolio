import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const {
    fastChecks,
    levelChecks,
    planRun,
    runChecks,
    slowWarning,
    writeSummary,
} = (await import(
    new URL('../scripts/check-runner.mjs', import.meta.url).href
)) as typeof import('../scripts/check-runner.mjs');

const all = levelChecks('full');

test('the fast checks come first in the full run', () => {
    const order = planRun(all, undefined);
    assert.deepEqual(order.slice(0, fastChecks.length), fastChecks);
});

test('a failing fast check skips the slow checks and names them', async () => {
    const ran: string[] = [];
    const results = await runChecks(all, undefined, async (name) => {
        ran.push(name);
        return name === 'lint' ? 1 : 0;
    });
    assert.ok(!ran.includes('test'));
    assert.ok(!ran.includes('build'));
    assert.ok(!ran.includes('test:standalone'));
    assert.deepEqual(
        results.filter((r) => r.skipped).map((r) => r.name),
        ['test', 'build', 'test:standalone'],
    );
    assert.ok(ran.includes('typecheck'), 'other fast checks still run');
});

test('slow checks run when every fast check passes', async () => {
    const ran: string[] = [];
    await runChecks(all, undefined, async (name) => {
        ran.push(name);
        return 0;
    });
    assert.deepEqual(ran, planRun(all, undefined));
    assert.ok(ran.includes('test:standalone'));
});

test('named checks run exactly as named, even after a failure', async () => {
    const ran: string[] = [];
    const results = await runChecks(
        all,
        ['test', 'lint', 'build'],
        async (name) => {
            ran.push(name);
            return name === 'lint' ? 1 : 0;
        },
    );
    assert.deepEqual(ran, ['test', 'lint', 'build']);
    assert.ok(results.every((r) => !r.skipped));
});

test('the summary names each check with its exit code and seconds, replacing the last', async (context) => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-summary-'));
    context.after(() => rmSync(directory, { recursive: true, force: true }));
    const path = join(directory, 'logs', 'summary.json');
    writeSummary(path, [{ name: 'build', code: 0, seconds: 99 }]);

    writeSummary(path, [
        { name: 'status:check', code: 0, seconds: 0.4567 },
        { name: 'lint', code: 1, seconds: 2 },
        { name: 'test', skipped: true },
    ]);

    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), {
        checks: [
            { name: 'status:check', exitCode: 0, seconds: 0.5 },
            { name: 'lint', exitCode: 1, seconds: 2 },
            { name: 'test', skipped: true },
        ],
    });
});

test('the quick level is the fast checks only', () => {
    assert.deepEqual(levelChecks('quick'), [
        'status:check',
        'format:check',
        'lint',
        'typecheck',
        'windowshide:check',
        'apptest:check',
    ]);
});

test('the full level is every check of CI and all the tests', () => {
    assert.deepEqual(levelChecks('full'), [
        ...levelChecks('quick'),
        'test',
        'build',
        'test:standalone',
    ]);
});

test('a full run over 5 minutes warns and points at the test timings', () => {
    const warning = slowWarning('full', 301) ?? '';
    assert.match(warning, /301s, over 5 minutes/u);
    assert.match(warning, /test-timings\.json/u);
    assert.equal(slowWarning('full', 300), undefined);
    assert.equal(slowWarning('quick', 301), undefined);
});
