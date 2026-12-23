// Runs the local checks with their output in log files, printing one line per
// check and, for a failure, only the lines that explain it. Usage:
//   npm run check                 all seven checks
//   npm run check -- lint test    only the named checks
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';

const allChecks = [
    'status:check',
    'format:check',
    'lint',
    'typecheck',
    'test',
    'build',
    'test:standalone',
];
const maxLines = 60;
const logDirectory = join('.scratch', 'check-logs');

const requested = process.argv.slice(2);
const unknown = requested.filter((name) => !allChecks.includes(name));
if (unknown.length > 0) {
    console.error(`Unknown checks: ${unknown.join(', ')}`);
    console.error(`Known checks: ${allChecks.join(', ')}`);
    process.exit(2);
}
const checks = requested.length > 0 ? requested : allChecks;
mkdirSync(logDirectory, { recursive: true });

function run(name, logPath) {
    return new Promise((resolve) => {
        const log = createWriteStream(logPath);
        // Check names come from allChecks only, so the command is safe to run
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
    if (name === 'test') {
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

let failed = 0;
for (const name of checks) {
    const logPath = join(logDirectory, `${name.replace(':', '-')}.log`);
    const started = Date.now();
    const code = await run(name, logPath);
    const seconds = ((Date.now() - started) / 1000).toFixed(0);
    if (code === 0) {
        console.log(`pass  ${name} (${seconds}s)`);
    } else {
        failed += 1;
        console.log(
            `FAIL  ${name} (${seconds}s, exit ${code}, log ${logPath})`,
        );
        console.log(explain(name, logPath));
    }
}
console.log(
    failed === 0
        ? `All ${checks.length} checks passed.`
        : `${failed} of ${checks.length} checks failed.`,
);
process.exit(failed === 0 ? 0 : 1);
