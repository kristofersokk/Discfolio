// Usage: npm run check:wait
// Waits for the check or test run of this worktree, queued or running, and
// prints its result: `npm run check`, `npm test`, `npm run test:files` or
// `npm run test:linux`. The quick level is not waited for, because Git hooks
// run it too. Runs that overlapped are each reported.
// It ends before the limit on a subagent's foreground command, about 180
// seconds, whether the run has finished or not. Exit codes:
//   0  passed
//   1  failed
//   2  still queued or running: run the command again
//   3  broken off without a result, no run is recorded, or this command failed
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
    isLive,
    logDirectory,
    readRecords,
    wasStopped,
} from './run-record.mjs';

const LIMIT_MS = 150_000;
const POLL_MS = 500;
// A run started together with this command needs a moment to be recorded, and
// the result of the run before it must not be taken for its own.
const SETTLE_MS = 3000;

const PASSED = 0;
const FAILED = 1;
const NOT_FINISHED = 2;
const NO_RESULT = 3;

/** @typedef {import('./run-record.mjs').RunRecord} RunRecord */

/** @param {number} milliseconds */
const seconds = (milliseconds) => `${Math.round(milliseconds / 1000)}s`;

/** @param {RunRecord} run */
function notFinished(run) {
    const { command, startedAt, turnAt } = run;
    const state = turnAt === undefined ? 'queued' : 'running';
    return `${command} is still ${state} after ${seconds(Date.now() - (turnAt ?? startedAt))}`;
}

/** @param {RunRecord} run */
function result(run) {
    const { command, pid, startedAt, turnAt, endedAt, exitCode } = run;
    const { failure, note } = run;
    const now = Date.now();
    if (wasStopped(run)) {
        const reason =
            endedAt === undefined
                ? `its process ${pid} is gone`
                : 'it was stopped by a signal';
        return {
            code: NO_RESULT,
            text: `${command} was broken off: ${reason}, and it started ${seconds(now - startedAt)} ago. It has no result.`,
        };
    }
    const ended = endedAt ?? now;
    const times = `(${seconds(ended - (turnAt ?? startedAt))}, ended ${seconds(now - ended)} ago)`;
    if (exitCode === 0)
        return {
            code: PASSED,
            text: `${command} passed ${times}.${note ? ` ${note}` : ''}`,
        };
    return {
        code: FAILED,
        text: `${command} failed ${times}.\n${failure ?? `It ended with exit code ${exitCode} and gave no reason. Read its own output.`}`,
    };
}

/**
 * Waits until no run recorded in `directory` goes on, for `limitMs` at most.
 *
 * @param {{
 *   directory?: string,
 *   limitMs?: number,
 *   pollMs?: number,
 *   settleMs?: number,
 * }} [options]
 * @returns {Promise<{ code: number, text: string }>}
 */
export async function waitForRuns({
    directory = logDirectory,
    limitMs = LIMIT_MS,
    pollMs = POLL_MS,
    settleMs = SETTLE_MS,
} = {}) {
    const started = Date.now();
    // An id stays with its process, so each run's is compared only once.
    /** @type {Set<string>} */
    const checked = new Set();
    let sawLive = false;
    while (true) {
        const live = readRecords(directory).filter(({ path, run }) => {
            const found = isLive(run, { checkId: !checked.has(path) });
            if (found) checked.add(path);
            return found;
        });
        const waited = Date.now() - started;
        if (live.length > 0) {
            sawLive = true;
            if (waited >= limitMs)
                return {
                    code: NOT_FINISHED,
                    text: `${live.map(({ run }) => notFinished(run)).join(', and ')}. Run npm run check:wait again.`,
                };
        } else if (sawLive || waited >= settleMs) {
            break;
        }
        await sleep(pollMs);
    }

    // Read again: a run may have written its result just before it was gone.
    const results = readRecords(directory).map(({ run }) => result(run));
    if (results.length === 0)
        return {
            code: NO_RESULT,
            text: 'No check or test run of this worktree is recorded.',
        };
    const codes = results.map(({ code }) => code);
    return {
        code:
            [FAILED, NO_RESULT].find((code) => codes.includes(code)) ?? PASSED,
        text: results.map(({ text }) => text).join('\n'),
    };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    try {
        const { code, text } = await waitForRuns();
        console.log(text);
        process.exitCode = code;
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`npm run check:wait failed: ${reason}`);
        // Not the code of a failed run, whose result is not known.
        process.exitCode = NO_RESULT;
    }
}
