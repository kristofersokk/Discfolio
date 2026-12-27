// Runs test files with the project's test setup and reporters, several files at
// a time. Arguments are passed on to `node --test`. Usage:
//   npm test                          every test file, on a fresh test build
//   npm run test:files -- <file>      the named files, without the build
// A run waits for any other test run or full check on the machine.
// DISCFOLIO_TEST_CONCURRENCY sets how many test files run at once; 1 runs them
// one after another.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { takeSharedTurn } from './check-runner.mjs';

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

async function main() {
    const appTests = appTestsWithoutBuild(process.argv.slice(2));
    if (appTests.length > 0) {
        console.error(
            `App tests need the test build of their own run. Run them with: npm test -- ${appTests.join(' ')}`,
        );
        process.exit(1);
    }
    let concurrency;
    try {
        concurrency = testConcurrency(process.env, availableParallelism());
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exit(1);
    }
    // The turn ends with this process, which outlives the tests.
    await takeSharedTurn(['test'], { exitOnSignal: false });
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
            '--test-reporter=./scripts/timings-reporter.mjs',
            '--test-reporter-destination=stdout',
            ...process.argv.slice(2),
        ],
        { stdio: 'inherit', windowsHide: true },
    );
    // Ctrl+C reaches the tests too; wait for them to clean up.
    process.on('SIGINT', () => {});
    for (const signal of ['SIGTERM', 'SIGHUP'])
        process.on(signal, () => tests.kill('SIGTERM'));
    tests.on('exit', (code) => process.exit(code ?? 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
