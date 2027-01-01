// Records the checks and test runs of a worktree, for `npm run check:wait`. Each
// run has a file of JSON lines beside its logs: one when it starts, one when its
// turn comes, and one with its result when it ends. A run that is killed never
// writes the last one.
import { randomUUID } from 'node:crypto';
import {
    appendFileSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
} from 'node:fs';
import { constants } from 'node:os';
import { join } from 'node:path';
import { TURN_VARIABLE } from './check-runner.mjs';
import { listProcesses, pidAlive } from './processes.mjs';

export const logDirectory = join('.scratch', 'check-logs');

// The start times of processes are cut to seconds on Linux, and can be off by
// some more there.
const START_TOLERANCE_MS = 5000;

/**
 * @typedef {{
 *   command: string,
 *   pid: number,
 *   startedAt: number,
 *   turnAt?: number,
 *   endedAt?: number,
 *   exitCode?: number,
 *   failure?: string,
 *   note?: string,
 * }} RunRecord Times are in milliseconds, like `Date.now()`.
 */

/** @param {string} directory the folder of the logs */
const recordsIn = (directory) => join(directory, 'runs');

/**
 * The command as it is typed, such as `npm run check -- lint`.
 *
 * @param {string} command
 * @param {string[]} args
 */
export function commandText(command, args) {
    return args.length > 0 ? `${command} -- ${args.join(' ')}` : command;
}

/** The exit code of a process that ends because of `signal`. */
export function signalExitCode(/** @type {NodeJS.Signals} */ signal) {
    return 128 + constants.signals[signal];
}

const stoppedCodes = /** @type {const} */ (['SIGHUP', 'SIGINT', 'SIGTERM']).map(
    signalExitCode,
);

/** @param {RunRecord} run */
export function wasStopped(run) {
    return run.exitCode === undefined || stoppedCodes.includes(run.exitCode);
}

/**
 * Records this process as a run of `command`, and its exit code when it exits.
 * The records of runs that have ended are removed, so what is left are runs
 * that overlapped with this one. A process that a run started, such as the
 * tests of a full check, is a part of that run and gets no record.
 *
 * @param {string} command
 */
export function recordRun(command) {
    if (process.env[TURN_VARIABLE]) return undefined;
    const folder = recordsIn(logDirectory);
    mkdirSync(folder, { recursive: true });
    for (const { path, run } of readRecords(logDirectory))
        if (!isLive(run)) rmSync(path, { force: true });

    const path = join(folder, `${randomUUID()}.jsonl`);
    const add = (/** @type {Partial<RunRecord>} */ fields) =>
        appendFileSync(path, `${JSON.stringify(fields)}\n`);
    /** @type {string | undefined} */
    let failure;
    /** @type {string | undefined} */
    let note;
    add({ command, pid: process.pid, startedAt: Date.now() });
    process.on('exit', (exitCode) =>
        add({
            endedAt: Date.now(),
            exitCode,
            ...(failure && { failure }),
            ...(note && { note }),
        }),
    );
    return {
        /** Says that the run no longer waits for other runs. */
        turnCame: () => add({ turnAt: Date.now() }),
        /** Gives the text that explains why the run is about to fail. */
        failed: (/** @type {string} */ text) => {
            failure = text;
        },
        /** Gives what to know about the run if it passes. */
        passedWith: (/** @type {string} */ text) => {
            note = text;
        },
    };
}

/**
 * The runs recorded in `directory`, the folder of the logs, by start time.
 *
 * @param {string} directory
 */
export function readRecords(directory) {
    const folder = recordsIn(directory);
    /** @type {{ path: string, run: RunRecord }[]} */
    const records = [];
    for (const name of filesIn(folder)) {
        const path = join(folder, name);
        const run = readRecord(path);
        if (run) records.push({ path, run });
    }
    return records.toSorted((a, b) => a.run.startedAt - b.run.startedAt);
}

/** @param {string} folder */
function filesIn(folder) {
    try {
        return readdirSync(folder);
    } catch (error) {
        if (isMissing(error)) return [];
        throw error;
    }
}

/**
 * @param {string} path
 * @returns {RunRecord | undefined} nothing if the run has only just made its
 *   file, or the next run has removed it, or a line of it is damaged
 */
function readRecord(path) {
    let text;
    try {
        text = readFileSync(path, 'utf8');
    } catch (error) {
        if (isMissing(error)) return undefined;
        throw error;
    }
    // What follows the last line break is a line that is still being written.
    const lines = text.split('\n').slice(0, -1);
    if (lines.length === 0) return undefined;
    try {
        return Object.assign({}, ...lines.map((line) => JSON.parse(line)));
    } catch (error) {
        if (error instanceof SyntaxError) return undefined;
        throw error;
    }
}

/** @param {unknown} error */
function isMissing(error) {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

/**
 * Whether the run still goes on. The system can give the id of a killed run to
 * a new process, which then started later than the run. Listing the processes
 * takes about a second on Windows, so `checkId` can leave that out.
 *
 * @param {RunRecord} run
 * @param {{ checkId?: boolean }} [options]
 */
export function isLive(run, { checkId = true } = {}) {
    if (run.endedAt !== undefined || !pidAlive(run.pid)) return false;
    if (!checkId) return true;
    const found = listProcesses().find(({ pid }) => pid === run.pid);
    return (
        found !== undefined &&
        (found.startedAt ?? 0) <= run.startedAt + START_TOLERANCE_MS
    );
}
