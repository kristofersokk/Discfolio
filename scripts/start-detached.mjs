import { spawn, spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * Starts `node <script>` in `cwd`, detached so it outlives this process and
 * without sharing this process's output pipes: a program that inherited them
 * would keep `npm run shot | tail` (and any caller that waits for the output to
 * end) from returning.
 *
 * With `log`, a path relative to `cwd`, the program's output replaces the
 * content of that file.
 *
 * @param {string} script
 * @param {string} [cwd]
 * @param {{ log?: string }} [options]
 * @returns {number} the id of a process that runs until the program ends: the
 *   program itself, or on Windows with `log` the shell that writes the log.
 */
export function startDetached(script, cwd = process.cwd(), { log } = {}) {
    if (log) mkdirSync(dirname(resolve(cwd, log)), { recursive: true });
    if (process.platform === 'win32') {
        // Windows passes every inheritable handle, the output pipes included,
        // to a spawned child; Start-Process passes none, unless it redirects
        // the output itself, so cmd does that.
        const quote = (value) => `'${value.replaceAll("'", "''")}'`;
        const [file, args] = log
            ? [
                  process.env.ComSpec || 'cmd.exe',
                  `/d /s /c ""${process.execPath}" "${script}" > "${log}" 2>&1"`,
              ]
            : [process.execPath, `"${script}"`];
        const result = spawnSync(
            'powershell.exe',
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                `(Start-Process -PassThru -FilePath ${quote(file)} -ArgumentList ${quote(args)} -WorkingDirectory ${quote(cwd)} -WindowStyle Hidden).Id`,
            ],
            {
                stdio: ['ignore', 'pipe', 'ignore'],
                encoding: 'utf8',
                windowsHide: true,
            },
        );
        const pid = Number(result.stdout);
        if (result.status !== 0 || !pid)
            throw new Error(`Could not start ${script} in the background.`);
        return pid;
    }
    const output = log ? openSync(resolve(cwd, log), 'w') : 'ignore';
    const child = spawn(process.execPath, [script], {
        cwd,
        detached: true,
        stdio: ['ignore', output, output],
        windowsHide: true,
    });
    if (typeof output === 'number') closeSync(output);
    child.unref();
    if (!child.pid)
        throw new Error(`Could not start ${script} in the background.`);
    return child.pid;
}
