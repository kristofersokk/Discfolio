// Runs test files with the project's test setup and reporters, several files at
// a time. Arguments are passed on to `node --test`. Usage:
//   npm test                          every test file, on a fresh test build
//   npm run test:files -- <file>      the named files, without the build
// A run waits for any other test run or full check on the machine, and
// `npm run check:wait` waits for the run.
// DISCFOLIO_TEST_CONCURRENCY sets how many test files run at once; 1 runs them
// one after another.
import { spawn } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { failureText, takeSharedTurn } from './check-runner.mjs';
import {
    commandText,
    logDirectory,
    recordRun,
    signalExitCode,
} from './run-record.mjs';

// More files at once save no time: the slowest file then takes as long as the
// whole run. Measured in docs/epics/29-faster-full-check, ticket 03.
const MOST_BY_DEFAULT = 6;

/**
 * How many test files run at once: half the cores, at most six, unless
 * DISCFOLIO_TEST_CONCURRENCY says otherwise, so that `npm run dev`, a demo or
 * other work still has room.
 *
 * @param {Record<string, string | undefined>} env
 * @param {number} cores
 */
export function testConcurrency(env, cores) {
    const setting = env.DISCFOLIO_TEST_CONCURRENCY;
    if (!setting)
        return Math.min(MOST_BY_DEFAULT, Math.max(1, Math.floor(cores / 2)));
    if (!/^[1-9]\d*$/u.test(setting))
        throw new Error(
            `DISCFOLIO_TEST_CONCURRENCY must be a whole number of at least 1, not "${setting}".`,
        );
    return Number(setting);
}

/**
 * The app test files named in the arguments of a run that makes no test build.
 * A pattern such as `!(*.app).test.ts` names none.
 *
 * @param {string[]} args
 */
export function appTestsWithoutBuild(args) {
    if (args.some((arg) => arg.startsWith('--test-global-setup'))) return [];
    return args.filter((arg) => arg.endsWith('.app.test.ts'));
}

const BUILD_OPTION = '--test-global-setup';
// Not test.log, which has the output of the full check's tests.
const logPath = join(logDirectory, 'test-run.log');

async function main() {
    const args = process.argv.slice(2);
    // `npm test` runs this script with the option that makes the test build.
    const typed = args.filter((arg) => !arg.startsWith(BUILD_OPTION));
    const record = recordRun(
        commandText(
            typed.length < args.length ? 'npm test' : 'npm run test:files',
            typed,
        ),
    );
    const refuse = (/** @type {string} */ reason) => {
        record?.failed(reason);
        console.error(reason);
        process.exit(1);
    };
    const appTests = appTestsWithoutBuild(args);
    if (appTests.length > 0)
        refuse(
            `App tests need the test build of their own run. Run them with: npm test -- ${appTests.join(' ')}`,
        );
    let concurrency;
    try {
        concurrency = testConcurrency(process.env, availableParallelism());
    } catch (error) {
        refuse(error instanceof Error ? error.message : String(error));
    }
    // The turn ends with this process, which outlives the tests.
    await takeSharedTurn(['test'], { exitOnSignal: false });
    if (record) {
        record.turnCame();
        writeFileSync(logPath, '');
    }
    const started = Date.now();
    const tests = spawn(
        process.execPath,
        [
            '--import',
            './tests/setup/resolve-path-alias.mjs',
            '--import',
            './tests/setup/isolate-local-state.mjs',
            '--test',
            `--test-concurrency=${concurrency}`,
            '--test-reporter=spec',
            '--test-reporter-destination=stdout',
            ...(record
                ? [
                      '--test-reporter=./scripts/log-reporter.mjs',
                      `--test-reporter-destination=${logPath}`,
                  ]
                : [
                      '--test-reporter=./scripts/timings-reporter.mjs',
                      '--test-reporter-destination=stdout',
                  ]),
            ...args,
        ],
        // The reporters print to the output, so what goes to the errors, such as
        // a failed test build, has to be added to the log.
        { stdio: ['inherit', 'inherit', 'pipe'], windowsHide: true },
    );
    /** @type {Buffer[]} */
    const errors = [];
    tests.stderr.on('data', (data) => errors.push(data));
    tests.stderr.pipe(process.stderr, { end: false });
    /** @type {NodeJS.Signals | undefined} */
    let stoppedBy;
    // Ctrl+C reaches the tests too; wait for them to clean up.
    for (const signal of /** @type {const} */ (['SIGINT', 'SIGTERM', 'SIGHUP']))
        process.on(signal, () => {
            stoppedBy = signal;
            if (signal !== 'SIGINT') tests.kill('SIGTERM');
        });
    tests.on('close', (exitCode) => {
        const code = stoppedBy ? signalExitCode(stoppedBy) : (exitCode ?? 1);
        if (record) {
            appendFileSync(logPath, Buffer.concat(errors));
            if (code !== 0)
                record.failed(failureText('test', { started, code, logPath }));
        }
        process.exit(code);
    });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
