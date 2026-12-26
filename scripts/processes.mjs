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

/**
 * Lists the running processes, with their working folder where that is cheap.
 *
 * @returns {Process[]}
 */
export function listProcesses() {
    if (process.platform === 'win32') {
        const out = execFileSync(
            'powershell.exe',
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine,@{n="StartedAt";e={if ($_.CreationDate) {([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds()}}} | ConvertTo-Json -Compress',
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
    // `lstart` has five words, such as "Fri Dec 26 19:54:43 2026".
    const out = execFileSync('ps', ['-eo', 'pid=,ppid=,lstart=,args='], {
        encoding: 'utf8',
        env: { ...process.env, LC_ALL: 'C' },
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
    });
    return out
        .split('\n')
        .map((line) =>
            /^\s*(\d+)\s+(\d+)\s+(\S+(?:\s+\S+){4})\s+(.*)$/u.exec(line),
        )
        .filter((match) => match !== null)
        .map(([, pid, ppid, started = '', commandLine]) => {
            let cwd;
            try {
                cwd = readlinkSync(`/proc/${pid}/cwd`);
            } catch {
                // No /proc (macOS) or not ours: the command line has to do.
            }
            return {
                pid: Number(pid),
                ppid: Number(ppid),
                startedAt: Date.parse(started),
                commandLine,
                cwd,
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
