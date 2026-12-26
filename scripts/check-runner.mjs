// Decides which checks run and in what order for scripts/check.mjs. Each level
// (quick, full) has its checks. The fast checks run first; when one
// fails, the slow checks are skipped. A failed check's log is cut to a short
// extract.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { constants } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import { lockText, tryLock, unlock } from './lock-file.mjs';

export const fastChecks = [
    'status:check',
    'format:check',
    'lint',
    'typecheck',
    'windowshide:check',
    'apptest:check',
    'links:check',
    'disables:check',
];

// The checks of each level, quick being part of full.
const levels = {
    quick: fastChecks,
    full: [...fastChecks, 'test', 'build', 'test:standalone'],
};
const FULL_LIMIT_SECONDS = 5 * 60;
const LOCK_NAME = 'full-check.lock';
const LOCK_POLL_MS = 2000;
const LOCK_REFUSED_LIMIT_MS = 30_000;
const MOST_LINES = 20;
const LONGEST_LINE = 200;
const INDENT = '    ';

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

// Waits until no other run on this machine is running the tests, and takes the
// turn with a lock file in `directory`, because the tests of two runs at once
// time out under the load. Prints the run it waits for, and each next one. Returns a function
// that ends the turn; the turn also ends when the process exits or is
// interrupted. A run without the tests needs no turn.
/**
 * @param {string[]} names the checks of the run
 * @param {{ directory: string, worktree: string, print: (line: string) => void, pollMs?: number }} options
 * @returns {Promise<() => void>}
 */
export async function takeTurn(
    names,
    { directory, worktree, print, pollMs = LOCK_POLL_MS },
) {
    if (!names.includes('test')) return () => {};
    const path = join(directory, LOCK_NAME);
    const text = lockText({ worktree });
    let waitingFor;
    let refusedSince;
    while (true) {
        try {
            const { taken, holder } = tryLock(path, text);
            if (taken) break;
            refusedSince = undefined;
            if (holder && holder.id !== waitingFor) {
                waitingFor = holder.id;
                print(
                    `wait  for the checks running in ${holder.worktree} (process ${holder.pid})`,
                );
            }
        } catch (error) {
            // Windows refuses access for a moment while another run handles
            // the lock. A refusal that lasts is a real problem.
            refusedSince ??= Date.now();
            if (Date.now() - refusedSince > LOCK_REFUSED_LIMIT_MS) throw error;
        }
        await sleep(pollMs);
    }

    const signals = /** @type {const} */ (['SIGINT', 'SIGTERM', 'SIGHUP']);
    const release = () => {
        unlock(path, text);
        process.off('exit', release);
        for (const signal of signals) process.off(signal, interrupt);
    };
    // A signal ends the process without its exit handlers unless it is handled.
    const interrupt = (/** @type {NodeJS.Signals} */ signal) =>
        process.exit(128 + constants.signals[signal]);
    process.on('exit', release);
    for (const signal of signals) process.on(signal, interrupt);
    return release;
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

// The lines of a failed test run worth reading, the failing tests' names first,
// so that the line limit does not hide them.
/** @param {string[]} lines */
function testFailures(lines) {
    const summary = lines.findIndex((line) =>
        line.startsWith('✖ failing tests:'),
    );
    const isName = (/** @type {string} */ line) =>
        summary >= 0 ? line.startsWith('✖ ') : /^\s*(?:✖|not ok) /u.test(line);
    // A run cut short has no summary of its failing tests.
    const found =
        summary >= 0
            ? lines.slice(summary + 1)
            : lines.filter((line) => isName(line) || /Error/u.test(line));
    const ordered = [
        ...found.filter(isName),
        ...found.filter((line) => !isName(line)),
    ];
    if (summary >= 0) return [lines[summary] ?? '', ...ordered];
    return ordered.length > 0 ? ordered : lines;
}

const BUILD_ERROR = /^[\s⨯]*(?:Failed to |\w*Error\b)|\berror TS\d+:/u;
const BUILD_WARNINGS = /^\s*Turbopack build encountered \d+ warnings?:/u;
const TEST_BUILD_FAILED = 'Error: The test build failed:';

// The lines of a failed `next build` from its first error on. Its banner and its
// warnings, which may stand before or after the error, are left out.
/** @param {string[]} lines */
function buildErrors(lines) {
    let inError = false;
    const errors = lines.filter((line) => {
        if (BUILD_ERROR.test(line)) inError = true;
        else if (BUILD_WARNINGS.test(line)) inError = false;
        return inError;
    });
    return errors.length > 0 ? errors : lines;
}

// The lines that explain a check's failure. When the test build fails, no test
// runs, and the build's output explains it.
/**
 * @param {string} name
 * @param {string[]} lines
 */
function relevantLines(name, lines) {
    if (name === 'build') return buildErrors(lines);
    if (name !== 'test') return lines;
    const testBuild = lines.indexOf(TEST_BUILD_FAILED);
    return testBuild >= 0
        ? buildErrors(lines.slice(testBuild + 1))
        : testFailures(lines);
}

// The extract printed for a failed check, indented: the start of the lines that
// explain it, each cut to length, then how many of the log's lines were left
// out. The log itself keeps everything.
/**
 * @param {string} name
 * @param {string} logPath
 */
export function failureExtract(name, logPath) {
    const lines = stripVTControlCharacters(readFileSync(logPath, 'utf8'))
        .split(/\r?\n/u)
        .filter((line) => line.trim() !== '');
    const shown = relevantLines(name, lines)
        .slice(0, MOST_LINES)
        .map((line) => {
            const indented = `${INDENT}${line}`;
            return indented.length > LONGEST_LINE
                ? `${indented.slice(0, LONGEST_LINE - 1)}…`
                : indented;
        });
    const leftOut = lines.length - shown.length;
    if (leftOut > 0)
        shown.push(
            `${INDENT}… ${leftOut} more ${leftOut === 1 ? 'line' : 'lines'} in ${logPath}`,
        );
    return shown.join('\n');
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
