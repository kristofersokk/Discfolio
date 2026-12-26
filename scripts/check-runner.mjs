// Decides which checks run and in what order for scripts/check.mjs. Each level
// (quick, full) has its checks. The fast checks run first; when one
// fails, the slow checks are skipped.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const fastChecks = [
    'status:check',
    'format:check',
    'lint',
    'typecheck',
    'windowshide:check',
    'apptest:check',
];

// The checks of each level, quick being part of full.
const levels = {
    quick: fastChecks,
    full: [...fastChecks, 'test', 'build', 'test:standalone'],
};
const FULL_LIMIT_SECONDS = 5 * 60;

/** @param {keyof typeof levels} level */
export function levelChecks(level) {
    return [...levels[level]];
}

// The warning for a full run that took too long, if it did.
/**
 * @param {keyof typeof levels} level
 * @param {number} seconds
 */
export function slowWarning(level, seconds) {
    if (level !== 'full' || seconds <= FULL_LIMIT_SECONDS) return undefined;
    return `warn  The full check took ${Math.round(seconds)}s, over 5 minutes. Look for slow test files in .scratch/check-logs/test-timings.json.`;
}

// The order to run in: the fast checks first, the rest after. Named checks
// run in the order given.
/**
 * @param {string[]} allChecks
 * @param {string[] | undefined} requested
 */
export function planRun(allChecks, requested) {
    if (requested && requested.length > 0) return requested;
    return [
        ...allChecks.filter((name) => fastChecks.includes(name)),
        ...allChecks.filter((name) => !fastChecks.includes(name)),
    ];
}

// Runs the planned checks with `run(name)` resolving to an exit code. Returns
// one result per check: `{ name, code }`, or `{ name, skipped: true }` for a
// slow check skipped because a fast check failed. Skipping applies only to a
// full run, not to checks named on the command line.
/**
 * @param {string[]} allChecks
 * @param {string[] | undefined} requested
 * @param {(name: string) => Promise<number>} run
 * @returns {Promise<{ name: string, code?: number, seconds?: number, skipped?: boolean }[]>}
 */
export async function runChecks(allChecks, requested, run) {
    const results = [];
    const fullRun = !requested || requested.length === 0;
    let fastFailed = false;
    for (const name of planRun(allChecks, requested)) {
        if (fullRun && fastFailed && !fastChecks.includes(name)) {
            results.push({ name, skipped: true });
            continue;
        }
        const started = Date.now();
        const code = await run(name);
        results.push({ name, code, seconds: (Date.now() - started) / 1000 });
        if (code !== 0 && fastChecks.includes(name)) fastFailed = true;
    }
    return results;
}

// Writes each check's result and seconds as JSON, replacing the previous file.
/**
 * @param {string} path
 * @param {Awaited<ReturnType<typeof runChecks>>} results
 */
export function writeSummary(path, results) {
    const checks = results.map(({ name, code, seconds, skipped }) =>
        skipped
            ? { name, skipped }
            : {
                  name,
                  exitCode: code,
                  seconds: Math.round((seconds ?? 0) * 10) / 10,
              },
    );
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify({ checks }, null, 4)}\n`);
}
