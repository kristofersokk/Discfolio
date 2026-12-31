// Runs the local checks with their output in log files, printing one line per
// check and, for a failure, a short extract of the lines that explain it. Each run writes
// every check's exit code and seconds to summary.json beside the logs. Usage:
//   npm run check                 the full level, as CI runs; the fast checks
//                                 run first, and a failure skips the rest
//   npm run check:quick           only the fast checks
//   npm run check -- lint test    only the named checks
// In GitHub Actions it also prints an annotation for each failing test or check,
// which `npm run ci:status` reads.
// A run that includes the tests waits for any other such run on the machine.
// `npm run check:wait` waits for a run with more than fast checks.
import { spawn } from 'node:child_process';
import { mkdirSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';
import {
    annotationCommands,
    failureAnnotations,
    failureText,
    fastChecks,
    levelChecks,
    planRun,
    runChecks,
    slowWarning,
    takeSharedTurn,
    writeSummary,
} from './check-runner.mjs';
import { commandText, logDirectory, recordRun } from './run-record.mjs';

const summaryPath = join(logDirectory, 'summary.json');

const args = process.argv.slice(2);
const level = args[0] === '--quick' ? 'quick' : 'full';
const requested = level === 'full' ? args : args.slice(1);
const knownChecks = levelChecks('full');
const planned = planRun(levelChecks(level), requested);
// Git hooks run the fast checks, whose result must not replace that of a run
// that someone waits for.
const record = planned.every((name) => fastChecks.includes(name))
    ? undefined
    : recordRun(commandText('npm run check', requested));
const unknown = requested.filter((name) => !knownChecks.includes(name));
if (unknown.length > 0) {
    const reason = `Unknown checks: ${unknown.join(', ')}`;
    record?.failed(reason);
    console.error(reason);
    console.error(`Known checks: ${knownChecks.join(', ')}`);
    process.exit(2);
}
mkdirSync(logDirectory, { recursive: true });
// Emptied first, so an interrupted run does not leave the last run's results.
writeSummary(summaryPath, []);

function run(name, logPath) {
    return new Promise((resolve) => {
        const log = createWriteStream(logPath);
        // Check names come from knownChecks only, so the command is safe to run
        // through the shell, which Windows needs to find npm.
        const child = spawn(`npm run --silent ${name}`, {
            shell: true,
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        child.stdout.pipe(log, { end: false });
        child.stderr.pipe(log, { end: false });
        child.on('close', (code) => log.end(() => resolve(code ?? 1)));
    });
}

// The turn ends with the process.
await takeSharedTurn(planned);
record?.turnCame();

const runStarted = Date.now();
/** @type {ReturnType<typeof failureAnnotations>[]} */
const annotations = [];
/** @type {string[]} */
const failures = [];
const results = await runChecks(levelChecks(level), requested, async (name) => {
    const logPath = join(logDirectory, `${name.replace(':', '-')}.log`);
    const started = Date.now();
    const code = await run(name, logPath);
    if (code === 0) {
        const seconds = ((Date.now() - started) / 1000).toFixed(0);
        console.log(`pass  ${name} (${seconds}s)`);
    } else {
        const failure = failureText(name, { started, code, logPath });
        console.log(failure);
        failures.push(failure);
        record?.failed(failures.join('\n'));
        annotations.push(failureAnnotations(name, logPath));
    }
    return code;
});
writeSummary(summaryPath, results);
const skipped = results.filter((result) => result.skipped);
if (skipped.length > 0)
    console.log(
        `skip  ${skipped.map((result) => result.name).join(', ')} (a fast check failed)`,
    );
const failed = results.filter((result) => result.code).length;
console.log(
    failed === 0
        ? `All ${results.length - skipped.length} checks passed.`
        : `${failed} of ${results.length} checks failed${skipped.length > 0 ? `, ${skipped.length} skipped` : ''}.`,
);
// Named checks are not the level's run, so its limit does not apply to them.
const warning =
    requested.length === 0
        ? slowWarning(level, (Date.now() - runStarted) / 1000)
        : undefined;
if (warning) console.log(warning);
if (process.env.GITHUB_ACTIONS === 'true')
    for (const command of annotationCommands(annotations)) console.log(command);
process.exit(failed === 0 ? 0 : 1);
