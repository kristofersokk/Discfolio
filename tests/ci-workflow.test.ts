import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

const { levelChecks } = (await import(
    new URL('../scripts/check-runner.mjs', import.meta.url).href
)) as typeof import('../scripts/check-runner.mjs');

type Step = {
    run?: string;
    uses?: string;
    if?: string;
    with?: Record<string, unknown>;
};

const workflow = parse(
    readFileSync(
        new URL('../.github/workflows/ci.yml', import.meta.url),
        'utf8',
    ),
) as { jobs: Record<string, { steps: Step[] }> };
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);

// The runner's list is the only list of checks.
test('CI runs the full check instead of listing the checks', () => {
    const commands = steps.map((step) => step.run);
    assert.ok(commands.includes('npm run check'), 'runs npm run check');
    const listed = levelChecks('full').filter((name) =>
        commands.some(
            (command) =>
                command === `npm run ${name}` || command === `npm ${name}`,
        ),
    );
    assert.deepEqual(listed, []);
});

test('CI uploads the check logs when a check fails', () => {
    const upload = steps.find((step) =>
        step.uses?.startsWith('actions/upload-artifact@'),
    );
    assert.equal(upload?.if, 'failure()');
    assert.equal(upload?.with?.path, '.scratch/check-logs/');
    // .scratch starts with a dot, so the action leaves it out by default.
    assert.equal(upload?.with?.['include-hidden-files'], true);
});
