// Lists and stops the processes of this machine.
import { execFileSync } from 'node:child_process';
import { readlinkSync } from 'node:fs';

/**
 * @typedef {{
 *   pid: number,
 *   ppid?: number,
 *   startedAt?: number,
 *   commandLine?: string,
 *   cwd?: string,
 * }} Process `startedAt` is in milliseconds, like `Date.now()`; `ps` cuts it
 *   to whole seconds.
 */

/** @param {number} pid */
export function pidAlive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error?.code === 'EPERM';
    }
}

/**
 * Lists the running processes, with their working folder where that is cheap.
 *
 * @returns {Process[]}
 */
export function listProcesses() {
    if (process.platform === 'win32') {
        // Without UTF-8 it writes in the OEM code page, which turns characters
        // such as `“` into `"` and so breaks the JSON.
        const out = execFileSync(
            'powershell.exe',
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine,@{n="StartedAt";e={if ($_.CreationDate) {([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds()}}} | ConvertTo-Json -Compress',
            ],
            {
                encoding: 'utf8',
                maxBuffer: 64 * 1024 * 1024,
                windowsHide: true,
            },
        );
        const rows = out.trim() ? JSON.parse(out) : [];
        return (Array.isArray(rows) ? rows : [rows]).map((r) => ({
            pid: r.ProcessId,
            ppid: r.ParentProcessId,
            startedAt: r.StartedAt ?? undefined,
            commandLine: r.CommandLine ?? '',
        }));
    }
    // Without `-ww`, `ps` cuts command lines to the width of the terminal, and on
    // macOS to 79 characters without one. A cut path can name another folder.
    // `lstart` names no time zone, so it is printed in UTC.
    const out = execFileSync('ps', ['-ww', '-eo', 'pid=,ppid=,lstart=,args='], {
        encoding: 'utf8',
        env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' },
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
    });
    return parsePsOutput(out).map((found) => {
        let cwd;
        try {
            cwd = readlinkSync(`/proc/${found.pid}/cwd`);
        } catch {
            // No /proc (macOS) or not ours: the command line has to do.
        }
        return { ...found, cwd };
    });
}

// A process id, its parent's, and the rest of the line.
const psLine = /^\s*(\d+)\s+(\d+)\s+(.*)$/su;
// `lstart`, such as "Sat Dec  5 19:54:43 2026", and the command line.
const psStartAndCommand =
    /^([A-Z][a-z]{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) +\d{1,2} \d{2}:\d{2}:\d{2} \d{4})\s+(.*)$/su;

/**
 * The processes in the output of `ps -eo pid=,ppid=,lstart=,args=`, run with
 * `TZ=UTC`.
 *
 * Where a line has no start time in the expected form, it is unknown where the
 * command line begins, and that stays empty, so that no caller stops the
 * process for what it seems to say. The process is still listed: it can be an
 * ancestor that links the current process to others that must be spared.
 *
 * @param {string} output
 * @returns {Process[]}
 */
export function parsePsOutput(output) {
    return output
        .split('\n')
        .map((line) => psLine.exec(line))
        .filter((match) => match !== null)
        .map(([, pid, ppid, rest = '']) => {
            const [, started = '', commandLine = ''] =
                psStartAndCommand.exec(rest) ?? [];
            const startedAt = Date.parse(`${started} UTC`);
            return {
                pid: Number(pid),
                ppid: Number(ppid),
                startedAt: Number.isNaN(startedAt) ? undefined : startedAt,
                commandLine,
            };
        });
}

/** Stops a process and, on Windows, its children. */
export function killProcess(pid) {
    if (process.platform === 'win32') {
        execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
            stdio: 'ignore',
            windowsHide: true,
        });
    } else {
        process.kill(pid, 'SIGKILL');
    }
}
