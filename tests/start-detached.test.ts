import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const moduleUrl = new URL('../scripts/start-detached.mjs', import.meta.url)
    .href;

function readPid(dir: string) {
    try {
        return Number(readFileSync(join(dir, 'pid.txt'), 'utf8'));
    } catch {
        return undefined;
    }
}

test('a command that starts a detached program returns, even through a pipe, while the program keeps running', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'start-detached-'));
    let launcher: ReturnType<typeof spawn> | undefined;
    try {
        // Stands in for the demo: runs until killed and records its pid.
        writeFileSync(
            join(dir, 'sleeper.mjs'),
            `import { writeFileSync } from 'node:fs';
writeFileSync('pid.txt', String(process.pid));
setInterval(() => {}, 1000);
`,
        );
        // Stands in for `npm run shot`: starts it, prints, and ends.
        const script = join(dir, 'launcher.mjs');
        writeFileSync(
            script,
            `import { startDetached } from ${JSON.stringify(moduleUrl)};
startDetached('sleeper.mjs', ${JSON.stringify(dir)});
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
        while (!readPid(dir) && Date.now() < deadline)
            await new Promise((resolve) => setTimeout(resolve, 200));
        const pid = readPid(dir);
        assert.ok(pid, 'the detached program did not start');
        process.kill(pid, 0); // still running
    } finally {
        launcher?.stdout?.destroy();
        launcher?.stderr?.destroy();
        launcher?.kill();
        const pid = readPid(dir);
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
