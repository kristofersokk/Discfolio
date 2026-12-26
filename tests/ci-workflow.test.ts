import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

const { fastChecks } = (await import(
    new URL('../scripts/check-runner.mjs', import.meta.url).href
)) as typeof import('../scripts/check-runner.mjs');

test('CI runs every fast check', () => {
    const workflow = parse(
        readFileSync(
            new URL('../.github/workflows/ci.yml', import.meta.url),
            'utf8',
        ),
    ) as { jobs: Record<string, { steps: { run?: string }[] }> };
    const commands = Object.values(workflow.jobs).flatMap((job) =>
        job.steps.map((step) => step.run),
    );
    const missing = fastChecks.filter(
        (name) => !commands.includes(`npm run ${name}`),
    );
    assert.deepEqual(missing, []);
});
