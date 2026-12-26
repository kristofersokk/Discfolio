// Usage: npm run worktree:clean -- <name> [--discard]
// Stops the demo recorded in `.claude/worktrees/<name>` and the processes
// running from it, removes the worktree and deletes its branch when that is
// merged. A folder that something still holds is retried for a while; when that
// is not enough, a rerun finishes the rest, branch included. "Merged" means an ancestor of `main` or of any other local
// `integration/*` branch, because `git branch -d` only checks the current
// branch and calls work merged into an integration branch "not fully merged".
// A worktree with uncommitted or untracked files is kept, with the files
// named, unless `--discard` is given. The current process and its ancestors
// (the shell, the agent session, an editor hosting it) are never stopped.
import { execFileSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    readFileSync,
    readlinkSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { readRecord, stopDemo as stopRecordedDemo } from './demo-record.mjs';

const retryDelayMs = 500;
const retryForMs = 30_000;
// What Windows reports while a process still holds a file or folder.
const heldCodes = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY']);

// Lowercases, unifies slashes and turns Git Bash drive paths (`/c/...`) at
// the start or after a space, quote or `=` into `c:/...`.
const normalize = (path) =>
    path
        .replaceAll('\\', '/')
        .replace(/\/+$/u, '')
        .toLowerCase()
        .replace(/(^|[\s"'=])\/([a-z])\//gu, '$1$2:/');

/** True when `text` contains `folder` as a whole path prefix. */
function mentionsFolder(text, folder) {
    const haystack = normalize(text);
    const needle = normalize(folder);
    let from = 0;
    for (;;) {
        const at = haystack.indexOf(needle, from);
        if (at === -1) return false;
        const next = haystack[at + needle.length];
        if (next === undefined || !/[\w.-]/u.test(next)) return true;
        from = at + 1;
    }
}

/**
 * The processes whose command line or working folder is inside `folder`,
 * leaving out `ownPid` and its ancestors.
 *
 * @param {{ pid: number, ppid?: number, commandLine?: string, cwd?: string }[]} processes
 * @param {string} folder
 * @param {number} [ownPid]
 */
export function matchProcesses(processes, folder, ownPid = process.pid) {
    const parentOf = new Map(processes.map((p) => [p.pid, p.ppid]));
    const spared = new Set();
    for (let pid = ownPid; pid !== undefined && !spared.has(pid);) {
        spared.add(pid);
        pid = parentOf.get(pid);
    }
    return processes.filter(
        (p) =>
            !spared.has(p.pid) &&
            (mentionsFolder(p.commandLine ?? '', folder) ||
                mentionsFolder(p.cwd ?? '', folder)),
    );
}

/** Lists running processes with their command lines (and cwd where cheap). */
export function listProcesses() {
    if (process.platform === 'win32') {
        const out = execFileSync(
            'powershell.exe',
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress',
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
            commandLine: r.CommandLine ?? '',
        }));
    }
    const out = execFileSync('ps', ['-eo', 'pid=,ppid=,args='], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
    });
    return out
        .split('\n')
        .map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/u.exec(line))
        .filter(Boolean)
        .map((m) => {
            const pid = Number(m[1]);
            let cwd;
            try {
                cwd = readlinkSync(`/proc/${pid}/cwd`);
            } catch {
                // No /proc (macOS) or not ours: the command line has to do.
            }
            return { pid, ppid: Number(m[2]), commandLine: m[3], cwd };
        });
}

/** Stops a process and its children. */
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

/** Deletes `folder`, trying again while something holds it. */
async function removeHeldFolder({ folder, removeFolder, wait, log, found }) {
    for (let waited = 0; ; waited += retryDelayMs) {
        try {
            removeFolder(folder);
            return;
        } catch (error) {
            if (!heldCodes.has(error?.code)) throw error;
            if (waited >= retryForMs) {
                const processes = found();
                throw new Error(
                    `Could not remove ${folder} after ${retryForMs / 1000} seconds of retries: ${error.message}\n` +
                        (processes.length > 0
                            ? `Processes found for this worktree:\n${processes
                                  .map((p) => `  ${p.pid}: ${p.commandLine}`)
                                  .join('\n')}\n`
                            : 'No process names this worktree in its command line.\n') +
                        'A process started with relative paths, or a shell whose working folder is the worktree, may hold the folder. ' +
                        'Stop it and run the command again to finish, branch included.',
                    { cause: error },
                );
            }
            if (waited === 0)
                log(
                    `${folder} is held (${error.code}); retrying for up to ${retryForMs / 1000} seconds`,
                );
            await wait(retryDelayMs);
        }
    }
}

/**
 * @param {{
 *   repo: string,
 *   name: string,
 *   discard?: boolean,
 *   listProcesses?: () => { pid: number, commandLine?: string, cwd?: string }[],
 *   kill?: (pid: number) => void,
 *   stopDemo?: (folder: string) => Promise<boolean>,
 *   removeFolder?: (folder: string) => void,
 *   wait?: (ms: number) => Promise<unknown>,
 *   git: (args: string[]) => string,
 *   log?: (message: string) => void,
 * }} options `repo` is the main folder; `discard` removes a worktree with
 *   uncommitted or untracked files instead of stopping.
 */
export async function cleanWorktree({
    repo,
    name,
    discard = false,
    listProcesses: list = listProcesses,
    kill = killProcess,
    stopDemo = stopRecordedDemo,
    removeFolder = (path) => rmSync(path, { recursive: true, force: true }),
    wait = sleep,
    git,
    log = () => {},
}) {
    if (!/^[\w][\w.-]*$/u.test(name))
        throw new Error(`Not a plain worktree name: ${name}`);
    const folder = join(repo, '.claude', 'worktrees', name);

    const normalizedFolder = normalize(folder);
    let branch;
    let registered = false;
    const checkedOut = new Set();
    for (const block of git(['worktree', 'list', '--porcelain']).split(
        /\r?\n\r?\n/u,
    )) {
        const path = /^worktree (.+)$/mu.exec(block)?.[1];
        const checkedOutBranch = /^branch refs\/heads\/(.+)$/mu.exec(
            block,
        )?.[1];
        if (path && normalize(path) === normalizedFolder) {
            registered = true;
            branch = checkedOutBranch;
        } else if (checkedOutBranch) checkedOut.add(checkedOutBranch);
    }

    // Git can drop the worktree and still leave its folder, and then no longer
    // knows the branch, so it is noted here until the cleanup is finished.
    const branchNote = join(
        resolve(repo, git(['rev-parse', '--git-common-dir']).trim()),
        'worktree-clean',
        name,
    );
    if (!registered && existsSync(branchNote)) {
        const noted = readFileSync(branchNote, 'utf8').trim();
        if (git(['branch', '--list', noted]).trim()) branch = noted;
    } else if (!registered && existsSync(folder)) {
        log(
            `Git no longer lists ${folder} and its branch was not noted; delete the branch by hand if it is merged`,
        );
    }

    if (registered && !discard && existsSync(folder)) {
        const dirty = git(['-C', folder, 'status', '--porcelain'])
            .split(/\r?\n/u)
            .filter(Boolean);
        if (dirty.length > 0)
            throw new Error(
                `Kept ${folder}: it has uncommitted or untracked files ` +
                    `(rerun with --discard to throw them away):\n${dirty.join('\n')}`,
            );
    }

    if (readRecord(folder)) await stopDemo(folder);

    const stopped = [];
    for (const p of matchProcesses(list(), folder)) {
        log(`stopping process ${p.pid}: ${p.commandLine ?? ''}`);
        try {
            kill(p.pid);
            stopped.push(p.pid);
            log(`stopped process ${p.pid}`);
        } catch (error) {
            log(`could not stop process ${p.pid}: ${error.message}`);
        }
    }

    let usedFallback = false;
    if (registered) {
        if (branch) {
            mkdirSync(dirname(branchNote), { recursive: true });
            writeFileSync(branchNote, `${branch}\n`);
        } else rmSync(branchNote, { force: true });
        try {
            git([
                'worktree',
                'remove',
                ...(discard ? ['--force'] : []),
                folder,
            ]);
        } catch (error) {
            // On Windows this can fail to delete the folder, often with
            // "Invalid argument" and nothing holding it; deleting it
            // ourselves works. Any other failure (a locked worktree, say)
            // stops here, with the worktree still listed.
            if (
                !/Invalid argument|failed to delete/u.test(
                    String(error.message),
                )
            ) {
                rmSync(branchNote, { force: true });
                throw error;
            }
            usedFallback = true;
            log(`git worktree remove failed (${error.message.trim()})`);
        }
    }
    // Also deletes a leftover folder git no longer lists as a worktree.
    if (existsSync(folder)) {
        usedFallback = true;
        await removeHeldFolder({
            folder,
            removeFolder,
            wait,
            log,
            found: () => matchProcesses(list(), folder),
        });
    }
    git(['worktree', 'prune']);

    let branchDeleted = false;
    if (branch && checkedOut.has(branch)) {
        log(`kept branch ${branch}: checked out in another worktree`);
    } else if (branch) {
        const refs = [
            'main',
            ...git([
                'for-each-ref',
                '--format=%(refname:short)',
                'refs/heads/integration',
            ])
                .split(/\r?\n/u)
                .filter(Boolean),
        ].filter((ref) => ref !== branch);
        const merged = refs.some((ref) => {
            try {
                git(['merge-base', '--is-ancestor', branch, ref]);
                return true;
            } catch {
                return false;
            }
        });
        if (merged) {
            git(['branch', '-D', branch]);
            branchDeleted = true;
        } else {
            log(`kept branch ${branch}: not merged into main or integration/*`);
        }
    }
    rmSync(branchNote, { force: true });
    return { folder, branch, stopped, usedFallback, branchDeleted };
}

async function main() {
    const args = process.argv.slice(2);
    const discard = args.includes('--discard');
    const names = args.filter((a) => a !== '--discard');
    const name = names[0];
    if (!name || names.length !== 1) {
        console.error('Usage: npm run worktree:clean -- <name> [--discard]');
        process.exit(2);
    }
    const run = (cwd) => (args) =>
        execFileSync('git', args, {
            cwd,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
        });
    const common = run(process.cwd())(['rev-parse', '--git-common-dir']).trim();
    const repo = dirname(resolve(process.cwd(), common));
    try {
        const report = await cleanWorktree({
            repo,
            name,
            discard,
            git: run(repo),
            log: (m) => console.log(m),
        });
        console.log(
            `removed ${report.folder}` +
                (report.branch
                    ? `; branch ${report.branch} ${report.branchDeleted ? 'deleted' : 'kept'}`
                    : ''),
        );
    } catch (error) {
        console.error(error.message);
        process.exit(1);
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
