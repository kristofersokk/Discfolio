// Decides which checks run and in what order for scripts/check.mjs. Each level
// (quick, full) has its checks. The fast checks run first; when one
// fails, the slow checks are skipped. A failed check's log is cut to a short
// extract, and in GitHub Actions also becomes annotations, which can be read
// without signing in.
import { execFileSync } from 'node:child_process';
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
// Tells the processes that a run starts which turn they are part of.
export const TURN_VARIABLE = 'DISCFOLIO_TEST_TURN';
const LOCK_POLL_MS = 2000;
const LOCK_REFUSED_LIMIT_MS = 30_000;
const MOST_LINES = 20;
const LONGEST_LINE = 200;
const INDENT = '    ';
// GitHub keeps this many errors of a workflow step, and drops the rest:
// https://github.com/actions/toolkit/blob/main/docs/problem-matchers.md#limitations
const MOST_ANNOTATIONS = 10;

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
// time out under the load. Prints the run it waits for, and each next one.
// Returns a function that ends the turn; the turn also ends when the process
// exits or is interrupted. A run without the tests needs no turn, and neither does one
// started by the run that has it, such as the tests of a full check: `env`,
// which the started processes get, says which turn that is.
/**
 * @param {string[]} names the checks of the run
 * @param {{
 *   directory: string,
 *   worktree: string,
 *   print: (line: string) => void,
 *   pollMs?: number,
 *   env?: Record<string, string | undefined>,
 *   exitOnSignal?: boolean,
 * }} options `exitOnSignal` is false for a caller that handles signals itself
 * @returns {Promise<() => void>}
 */
export async function takeTurn(
    names,
    {
        directory,
        worktree,
        print,
        pollMs = LOCK_POLL_MS,
        env = process.env,
        exitOnSignal = true,
    },
) {
    if (!names.includes('test')) return () => {};
    const path = join(directory, LOCK_NAME);
    const text = lockText({ worktree });
    const partOf = env[TURN_VARIABLE];
    let waitingFor;
    let refusedSince;
    while (true) {
        try {
            const { taken, holder } = tryLock(path, text);
            if (taken) break;
            refusedSince = undefined;
            if (holder && partOf && holder.id === partOf) return () => {};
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

    env[TURN_VARIABLE] = JSON.parse(text).id;
    const signals = /** @type {const} */ (['SIGINT', 'SIGTERM', 'SIGHUP']);
    const release = () => {
        unlock(path, text);
        delete env[TURN_VARIABLE];
        process.off('exit', release);
        for (const signal of signals) process.off(signal, interrupt);
    };
    // A signal ends the process without its exit handlers unless it is handled.
    const interrupt = (/** @type {NodeJS.Signals} */ signal) =>
        process.exit(128 + constants.signals[signal]);
    process.on('exit', release);
    if (exitOnSignal)
        for (const signal of signals) process.on(signal, interrupt);
    return release;
}

// Takes the turn that all worktrees of this repository share, as `takeTurn`.
/**
 * @param {string[]} names
 * @param {{ exitOnSignal?: boolean }} [options]
 */
export async function takeSharedTurn(names, options = {}) {
    if (!names.includes('test')) return () => {};
    const gitPath = (/** @type {string} */ option) =>
        execFileSync('git', ['rev-parse', '--path-format=absolute', option], {
            encoding: 'utf8',
            windowsHide: true,
        }).trim();
    return takeTurn(names, {
        directory: gitPath('--git-common-dir'),
        worktree: gitPath('--show-toplevel'),
        print: (line) => console.log(line),
        ...options,
    });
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

// The lines of a log that are not blank, without colour codes.
/** @param {string} logPath */
function readLog(logPath) {
    return stripVTControlCharacters(readFileSync(logPath, 'utf8'))
        .split(/\r?\n/u)
        .filter((line) => line.trim() !== '');
}

/** @param {string} line */
function cut(line) {
    return line.length > LONGEST_LINE
        ? `${line.slice(0, LONGEST_LINE - 1)}…`
        : line;
}

// The extract printed for a failed check, indented: the start of the lines that
// explain it, each cut to length, then how many of the log's lines were left
// out. The log itself keeps everything.
/**
 * @param {string} name
 * @param {string} logPath
 */
export function failureExtract(name, logPath) {
    const lines = readLog(logPath);
    const shown = relevantLines(name, lines)
        .slice(0, MOST_LINES)
        .map((line) => cut(`${INDENT}${line}`));
    const leftOut = lines.length - shown.length;
    if (leftOut > 0)
        shown.push(
            `${INDENT}… ${leftOut} more ${leftOut === 1 ? 'line' : 'lines'} in ${logPath}`,
        );
    return shown.join('\n');
}

// What is printed for a failed check: its name, where its log is, and the
// extract of the log.
/**
 * @param {string} name
 * @param {{ started: number, code: number, logPath: string }} run
 */
export function failureText(name, { started, code, logPath }) {
    const seconds = ((Date.now() - started) / 1000).toFixed(0);
    return `FAIL  ${name} (${seconds}s, exit ${code}, log ${logPath})\n${failureExtract(name, logPath)}`;
}

const TEST_PLACE = /^test at (.+):(\d+):\d+$/u;
const FAILED_TEST = /^✖ (.+) \([\d.]+ms\)/u;
const TEST_RESULT = /^\s*[✖✔▶⚠﹣] /u;
const STACK_FRAME =
    /^\s+at .*(?::\d+:\d+\)?|\((?:<anonymous>|native)\))(?: \{)?$/u;
const ERROR_CAUSE = /^\s*\[cause\]: /u;

// What a test file printed before its own result, which explains why it failed
// outside its tests: Node.js then reports no more than 'test failed'.
/**
 * @param {string[]} lines the log before the summary of the failing tests
 * @param {string} name
 */
function fileOutput(lines, name) {
    const end = lines.findIndex((line) => FAILED_TEST.exec(line)?.[1] === name);
    if (end < 0) return [];
    const start = lines.slice(0, end).findLastIndex((l) => TEST_RESULT.test(l));
    return lines
        .slice(start + 1, end)
        .filter((line) => !STACK_FRAME.test(line))
        .slice(-MOST_LINES);
}

// The lines of a test's error up to its stack trace, and its causes.
/** @param {string[]} lines */
function errorLines(lines) {
    const stack = lines.findIndex((line) => STACK_FRAME.test(line));
    if (stack < 0) return lines;
    return [
        ...lines.slice(0, stack),
        ...lines.slice(stack).filter((line) => ERROR_CAUSE.test(line)),
    ].map((line) => (ERROR_CAUSE.test(line) ? line.trim() : line));
}

/**
 * @typedef {{ title: string, message: string, file?: string, line?: number }} Annotation
 */

// The annotations of a failed check: one for each test in the summary of the
// failing tests, or one for the whole check when there is none.
/**
 * @param {string} name
 * @param {string} logPath
 * @returns {Annotation[]}
 */
export function failureAnnotations(name, logPath) {
    const lines = readLog(logPath);
    const summary = lines.findIndex((l) => l.startsWith('✖ failing tests:'));
    /** @type {Annotation[]} */
    const annotations = [];
    if (name === 'test' && summary >= 0) {
        const failures = lines.slice(summary + 1);
        // Each test's place and name stand on two lines, and its error follows.
        const starts = failures.flatMap((line, index) =>
            TEST_PLACE.test(line) ? [index] : [],
        );
        for (const [index, start] of starts.entries()) {
            const [, file = '', line] =
                TEST_PLACE.exec(failures[start] ?? '') ?? [];
            const title = FAILED_TEST.exec(failures[start + 1] ?? '')?.[1];
            // A failing `todo` test is listed too, with another mark.
            if (!title) continue;
            const error = errorLines(
                failures
                    .slice(start + 2, starts[index + 1])
                    .map((text) => text.replace(/^ {2}/u, '')),
            );
            const output =
                error.join('') === "'test failed'"
                    ? fileOutput(lines.slice(0, summary), title)
                    : [];
            annotations.push({
                title: cut(title.replaceAll('\\', '/')),
                file: file.replaceAll('\\', '/'),
                line: Number(line),
                message: annotationMessage(output.length > 0 ? output : error),
            });
        }
    }
    if (annotations.length > 0) return annotations;
    const message = annotationMessage(relevantLines(name, lines));
    return [
        {
            title: `${name} failed`,
            message: message || 'The check printed nothing.',
        },
    ];
}

/** @param {string[]} lines */
function annotationMessage(lines) {
    return lines.slice(0, MOST_LINES).map(cut).join('\n');
}

// The commands that make GitHub Actions show the annotations of the failed
// checks, up to the number it keeps: at least one for each check, then the
// others in order. The last one says how many were left out. The escapes are
// those of https://github.com/actions/toolkit/blob/main/packages/core/src/command.ts
/** @param {Annotation[][]} checks the annotations of each failed check */
export function annotationCommands(checks) {
    let spare = MOST_ANNOTATIONS - checks.length;
    const shown = checks
        .flatMap(([first, ...others]) => {
            const extra = others.slice(0, Math.max(0, spare));
            spare -= extra.length;
            return first ? [first, ...extra] : [];
        })
        .slice(0, MOST_ANNOTATIONS);
    const leftOut = checks.flat().length - shown.length;
    return shown.map(({ title, file, line, message }, index) => {
        const properties = Object.entries({ file, line, title })
            .filter(([, value]) => value !== undefined)
            .map(([key, value]) => `${key}=${escapeProperty(String(value))}`);
        const note =
            leftOut > 0 && index === shown.length - 1
                ? `\n… ${leftOut} more ${leftOut === 1 ? 'failure is' : 'failures are'} only in the log`
                : '';
        return `::error ${properties.join(',')}::${escapeData(message + note)}`;
    });
}

/** @param {string} text */
function escapeData(text) {
    return text
        .replaceAll('%', '%25')
        .replaceAll('\r', '%0D')
        .replaceAll('\n', '%0A');
}

/** @param {string} text */
function escapeProperty(text) {
    return escapeData(text).replaceAll(':', '%3A').replaceAll(',', '%2C');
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
