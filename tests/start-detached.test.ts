import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const moduleUrl = new URL('../scripts/start-detached.mjs', import.meta.url)
    .href;

function readPid(file: string) {
    try {
        return Number(readFileSync(file, 'utf8'));
    } catch {
        return undefined;
    }
}

test('a command that starts a detached program returns, even through a pipe, while the program keeps running', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'start-detached-'));
    let launcher: ReturnType<typeof spawn> | undefined;
    // The id the program writes itself, and the one `startDetached` returns.
    const pidFile = join(dir, 'pid.txt');
    const startedFile = join(dir, 'started.txt');
    try {
        // Stands in for the demo: records its pid and runs until killed, or for
        // a minute, should the test be cut off before it can kill it.
        writeFileSync(
            join(dir, 'sleeper.mjs'),
            `import { writeFileSync } from 'node:fs';
writeFileSync('pid.txt', String(process.pid));
setTimeout(() => {}, 60_000);
`,
        );
        // Stands in for `npm run shot`: starts it, prints, and ends.
        const script = join(dir, 'launcher.mjs');
        writeFileSync(
            script,
            `import { writeFileSync } from 'node:fs';
import { startDetached } from ${JSON.stringify(moduleUrl)};
const pid = startDetached('sleeper.mjs', ${JSON.stringify(dir)});
writeFileSync(${JSON.stringify(startedFile)}, String(pid));
console.log('done');
`,
        );
        // Output goes through a shell pipeline, as when `npm run shot | tail`
        // is run: the pipeline ends only when every holder of the pipe has
        // closed it, so a detached program that inherited it hangs it.
        launcher =
            process.platform === 'win32'
                ? spawn(
                      'cmd',
                      [
                          '/d',
                          '/s',
                          '/c',
                          `""${process.execPath}" "${script}" | findstr ."`,
                      ],
                      {
                          stdio: ['ignore', 'pipe', 'pipe'],
                          windowsHide: true,
                          windowsVerbatimArguments: true,
                      },
                  )
                : spawn(
                      'sh',
                      ['-c', `"${process.execPath}" "${script}" | cat`],
                      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
                  );
        let output = '';
        launcher.stdout?.on('data', (chunk) => (output += chunk));
        launcher.stderr?.on('data', (chunk) => (output += chunk));
        const closed = await Promise.race([
            new Promise<boolean>((resolve) =>
                launcher?.on('close', () => resolve(true)),
            ),
            new Promise<boolean>((resolve) =>
                setTimeout(() => resolve(false), 15_000).unref(),
            ),
        ]);
        assert.equal(closed, true, 'the command did not return');
        assert.match(output, /done/u);
        const deadline = Date.now() + 15_000;
        while (!readPid(pidFile) && Date.now() < deadline)
            await new Promise((resolve) => setTimeout(resolve, 200));
        const pid = readPid(pidFile);
        assert.ok(pid, 'the detached program did not start');
        process.kill(pid, 0); // still running
    } finally {
        // A test that failed early may be ahead of the launcher, or of the
        // program's own `pid.txt`, so wait for the id the launcher is given.
        const deadline = Date.now() + 15_000;
        while (
            launcher?.exitCode === null &&
            launcher.signalCode === null &&
            !readPid(startedFile) &&
            Date.now() < deadline
        )
            await new Promise((resolve) => setTimeout(resolve, 100));
        launcher?.stdout?.destroy();
        launcher?.stderr?.destroy();
        launcher?.kill();
        const pid = readPid(startedFile);
        if (pid) {
            try {
                process.kill(pid);
            } catch {
                // Already gone.
            }
        }
        rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
});
