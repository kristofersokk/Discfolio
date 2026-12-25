import { spawn, spawnSync } from 'node:child_process';

/**
 * Starts `node <script>` in `cwd`, detached so it outlives this process and
 * without sharing this process's output pipes: a program that inherited them
 * would keep `npm run shot | tail` (and any caller that waits for the output to
 * end) from returning.
 */
export function startDetached(script, cwd = process.cwd()) {
    if (process.platform === 'win32') {
        // Windows passes every inheritable handle, the output pipes included,
        // to a spawned child; Start-Process passes none.
        const quote = (value) => `'${value.replaceAll("'", "''")}'`;
        const result = spawnSync(
            'powershell.exe',
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                `Start-Process -FilePath ${quote(process.execPath)} -ArgumentList ${quote(`"${script}"`)} -WorkingDirectory ${quote(cwd)} -WindowStyle Hidden`,
            ],
            { stdio: 'ignore', windowsHide: true },
        );
        if (result.status !== 0)
            throw new Error(`Could not start ${script} in the background.`);
        return;
    }
    const child = spawn(process.execPath, [script], {
        cwd,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
    });
    child.unref();
}
