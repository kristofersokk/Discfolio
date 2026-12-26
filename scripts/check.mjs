// Runs the local checks with their output in log files, printing one line per
// check and, for a failure, only the lines that explain it. Each run writes
// every check's exit code and seconds to summary.json beside the logs. Usage:
//   npm run check                 the full level, as CI runs; the fast checks
//                                 run first, and a failure skips the rest
//   npm run check:normal          the same without the app tests
//   npm run check:quick           only the fast checks
//   npm run check -- lint test    only the named checks
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';
import {
    levelChecks,
    runChecks,
    slowWarning,
    writeSummary,
} from './check-runner.mjs';

const maxLines = 60;
const logDirectory = join('.scratch', 'check-logs');
const summaryPath = join(logDirectory, 'summary.json');

const args = process.argv.slice(2);
const level =
    args[0] === '--quick'
        ? 'quick'
        : args[0] === '--normal'
          ? 'normal'
          : 'full';
const requested = level === 'full' ? args : args.slice(1);
const knownChecks = [
    ...new Set([...levelChecks('full'), ...levelChecks('normal')]),
];
const unknown = requested.filter((name) => !knownChecks.includes(name));
if (unknown.length > 0) {
    console.error(`Unknown checks: ${unknown.join(', ')}`);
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

// The lines worth reading in a failed check's log, capped at maxLines.
function explain(name, logPath) {
    const lines = readFileSync(logPath, 'utf8')
        .split(/\r?\n/u)
        .filter((line) => line.trim() !== '');
    let relevant = lines;
    if (name === 'test' || name === 'test:normal') {
        const start = lines.findIndex((line) => /failing tests:/u.test(line));
        relevant =
            start >= 0
                ? lines.slice(start)
                : lines.filter((line) => /✖|not ok|Error/u.test(line));
    }
    const shown = relevant.slice(0, maxLines);
    if (relevant.length > shown.length)
        shown.push(
            `… ${relevant.length - shown.length} more lines in ${logPath}`,
        );
    return shown.map((line) => `    ${line}`).join('\n');
}

const runStarted = Date.now();
const results = await runChecks(levelChecks(level), requested, async (name) => {
    const logPath = join(logDirectory, `${name.replace(':', '-')}.log`);
    const started = Date.now();
    const code = await run(name, logPath);
    const seconds = ((Date.now() - started) / 1000).toFixed(0);
    if (code === 0) {
        console.log(`pass  ${name} (${seconds}s)`);
    } else {
        console.log(
            `FAIL  ${name} (${seconds}s, exit ${code}, log ${logPath})`,
        );
        console.log(explain(name, logPath));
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
process.exit(failed === 0 ? 0 : 1);
