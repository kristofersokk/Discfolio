import assert from 'node:assert/strict';
import { test } from 'node:test';

const { fastChecks, planRun, runChecks } = (await import(
    new URL('../scripts/check-runner.mjs', import.meta.url).href
)) as typeof import('../scripts/check-runner.mjs');

const all = [
    'status:check',
    'format:check',
    'lint',
    'typecheck',
    'windowshide:check',
    'test',
    'build',
    'test:standalone',
];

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
