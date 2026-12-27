// Usage: npm run worktree:clean -- <name> [--discard]
// Stops the demo recorded in `.claude/worktrees/<name>` and the processes
// running from it, removes the worktree and deletes its branch when that is
// merged. A folder that something still holds is retried for a while; when that
// is not enough, a rerun finishes the rest, branch included. "Merged" means an
// ancestor of `main` or of any other local `integration/*` branch, because
// `git branch -d` only checks the current branch and calls work merged into an
// integration branch "not fully merged".
// A worktree whose branch is not merged is kept, before anything is stopped or
// deleted, unless `--discard` is given, which still keeps the branch. So is one
// whose branch never had a commit of its own, which would look merged although
// an agent may have just started in it (`--discard` deletes that branch), one
// with uncommitted or untracked files, which are named, and a folder that Git
// does not list and no earlier run left behind. The current process and its
// ancestors (the shell, the agent session, an editor hosting it) are never
// stopped.
import { execFileSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { readRecord, stopDemo as stopRecordedDemo } from './demo-record.mjs';
import { killProcess, listProcesses } from './processes.mjs';

const retryDelayMs = 500;
const retryForMs = 30_000;
const mostEntriesNamed = 20;
// What Windows reports while a process still holds a file or folder.
const heldCodes = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY']);

// What can stand before a path in a command line. A colon is left out, because
// `host:/repo` is a folder of another machine.
const delimiter = /[\s"'`=,;|&<>()[\]{}]/u.source;
const drivePath = new RegExp(String.raw`(^|${delimiter})/([a-z])/`, 'gu');
// The start of a path: also after `file://`, `file:///` (before a drive) and
// `\\?\`, which `normalize` writes with forward slashes.
const pathStart = new RegExp(
    String.raw`(?:^|${delimiter}|file:///?|//\?/)$`,
    'u',
);

// Lowercases, unifies slashes and turns Git Bash drive paths (`/c/...`) at
// the start or after a delimiter into `c:/...`.
const normalize = (path) =>
    path
        .replaceAll('\\', '/')
        .replace(/\/+$/u, '')
        .toLowerCase()
        .replace(drivePath, '$1$2:/');

/** True when `commandLine` names `folder` or a path inside it. */
function mentionsFolder(commandLine, folder) {
    const haystack = normalize(commandLine);
    const needle = normalize(folder);
    let from = 0;
    for (;;) {
        const at = haystack.indexOf(needle, from);
        if (at === -1) return false;
        const next = haystack[at + needle.length];
        if (
            pathStart.test(haystack.slice(0, at)) &&
            (next === undefined || !/[\w.-]/u.test(next))
        )
            return true;
        from = at + 1;
    }
}

/** True when the working folder `cwd` is `folder` or inside it. */
function isInsideFolder(cwd, folder) {
    // Linux appends this when the working folder no longer exists.
    const path = normalize(cwd.replace(/ \(deleted\)$/u, ''));
    const parent = normalize(folder);
    return path === parent || path.startsWith(`${parent}/`);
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
                isInsideFolder(p.cwd ?? '', folder)),
    );
}

/** What `folder` holds, for a message. */
function contentsOf(folder) {
    const names = readdirSync(folder, { withFileTypes: true }).map((entry) =>
        entry.isDirectory() ? `${entry.name}/` : entry.name,
    );
    if (names.length === 0) return 'It is empty.';
    const more = names.length - mostEntriesNamed;
    return `It holds:\n${names.slice(0, mostEntriesNamed).join('\n')}${more > 0 ? `\n… and ${more} more` : ''}`;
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

/** True when two spellings name the same folder. */
export const isSameFolder = (a, b) => normalize(a) === normalize(b);

/** Refuses a worktree name that could lead outside `.claude/worktrees`. */
export function assertWorktreeName(name) {
    if (!/^[\w][\w.-]*$/u.test(name))
        throw new Error(`Not a plain worktree name: ${name}`);
}

/**
 * The worktrees Git lists, the main folder included. One on no branch has no
 * `branch`.
 *
 * @param {(args: string[]) => string} git
 */
export function listWorktrees(git) {
    return git(['worktree', 'list', '--porcelain'])
        .split(/\r?\n\r?\n/u)
        .flatMap((block) => {
            const path = /^worktree (.+)$/mu.exec(block)?.[1];
            if (!path) return [];
            return {
                path,
                branch: /^branch refs\/heads\/(.+)$/mu.exec(block)?.[1],
                head: /^HEAD (.+)$/mu.exec(block)?.[1] ?? '',
            };
        });
}

/** The main folder of the current checkout, and a function to run Git in it. */
export function openMainFolder() {
    const run = (cwd) => (args) =>
        execFileSync('git', args, {
            cwd,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
        });
    const common = run(process.cwd())(['rev-parse', '--git-common-dir']).trim();
    const repo = dirname(resolve(process.cwd(), common));
    return { repo, git: run(repo) };
}

/**
 * True when `commit` (a full ref or a hash) is an ancestor of `main` or of an
 * `integration/*` branch other than itself.
 */
function isMerged(git, commit) {
    const refs = [
        'refs/heads/main',
        ...git([
            'for-each-ref',
            '--format=%(refname)',
            'refs/heads/integration',
        ])
            .split(/\r?\n/u)
            .filter(Boolean),
    ];
    return refs.some((ref) => {
        if (ref === commit) return false;
        try {
            git(['merge-base', '--is-ancestor', commit, ref]);
            return true;
        } catch {
            return false;
        }
    });
}

// How Git's log of a branch names what makes a new commit on it. A rebase, a
// reset and a fast-forward are left out, because a branch without commits also
// follows its integration branch with them.
const commitEntry =
    /^(?:commit|cherry-pick|revert|am)\b[^:]*: |^(?:merge|pull)\b.*: Merge made by /u;

/**
 * True when Git's log of `branch` shows that it got commits of its own since it
 * was created. An `integration/*` branch gets them by fast-forward from any
 * branch but `main`. A log that has expired shows nothing, so false can also
 * mean unknown.
 *
 * @param {(args: string[]) => string} git
 * @param {string} branch
 */
export function hasOwnCommits(git, branch) {
    const entries = git([
        'reflog',
        'show',
        '--format=%gs',
        `refs/heads/${branch}`,
        '--',
    ]).split(/\r?\n/u);
    // Newest first. What is older than a reset of the name, as by
    // `git checkout -B`, belongs to an earlier branch.
    const created = entries.findIndex((entry) =>
        /^branch: (?:Created from|Reset to) /u.test(entry),
    );
    const isIntegration = branch.startsWith('integration/');
    return (created === -1 ? entries : entries.slice(0, created)).some(
        (entry) =>
            commitEntry.test(entry) ||
            (isIntegration &&
                /^(?:merge|pull|fetch)\b.*: fast-forward$/iu.test(entry) &&
                !/[\s/]main:/u.test(entry)),
    );
}

/**
 * Why the worktree in `folder` must be kept, one text per reason.
 *
 * @param {{
 *   git: (args: string[]) => string,
 *   folder: string,
 *   branch?: string,
 *   head: string,
 *   resumed: boolean,
 * }} options `resumed` when an earlier run had begun to remove it.
 */
function reasonsToKeep({ git, folder, branch, head, resumed }) {
    if (!existsSync(join(folder, '.git'))) {
        // Git would answer for the main folder here. An earlier run that was
        // killed while deleting has already made these checks.
        return resumed
            ? []
            : [
                  `its .git file is missing, so Git cannot tell what is uncommitted. ${contentsOf(folder)}`,
              ];
    }
    const reasons = [];
    if (!isMerged(git, branch ? `refs/heads/${branch}` : head))
        reasons.push(
            branch
                ? `its branch ${branch} is not merged into main or another integration/* branch. ` +
                      'Merge it first; --discard keeps the branch, but not the files Git ignores'
                : `it has no branch, and its commit ${head} is not merged into main or an integration/* branch. ` +
                      'Give it a branch first; --discard loses the commits that no branch has',
        );
    else if (branch && !resumed && !hasOwnCommits(git, branch))
        reasons.push(
            `Git's log of its branch ${branch} shows no commit made on it, so someone may have just started there. ` +
                '--discard deletes the branch too',
        );
    const dirty = git(['-C', folder, 'status', '--porcelain'])
        .split(/\r?\n/u)
        // Files that the earlier run had deleted when it stopped.
        .filter((line) => line && !(resumed && line.startsWith(' D ')));
    if (dirty.length > 0)
        reasons.push(
            `it has uncommitted or untracked files:\n${dirty.join('\n')}`,
        );
    return reasons;
}

/**
 * @param {{
 *   repo: string,
 *   name: string,
 *   discard?: boolean,
 *   listProcesses?: () => import('./processes.mjs').Process[],
 *   kill?: (pid: number) => void,
 *   stopDemo?: typeof stopRecordedDemo,
 *   removeFolder?: (folder: string) => void,
 *   wait?: (ms: number) => Promise<unknown>,
 *   git: (args: string[]) => string,
 *   log?: (message: string) => void,
 * }} options `repo` is the main folder; `discard` removes a worktree with
 *   an unmerged branch (which stays), a branch without commits or uncommitted or untracked files, or a
 *   folder Git does not list, instead of stopping.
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
    assertWorktreeName(name);
    const folder = join(repo, '.claude', 'worktrees', name);

    const worktrees = listWorktrees(git);
    const listed = worktrees.find(({ path }) => isSameFolder(path, folder));
    const registered = listed !== undefined;
    let branch = listed?.branch;
    const head = listed?.head ?? '';
    const checkedOut = new Set(
        worktrees.filter((w) => w !== listed).map((w) => w.branch),
    );

    // Git can drop the worktree and still leave its folder, and then no longer
    // knows the branch, so it is noted here until the cleanup is finished.
    const branchNote = join(
        resolve(repo, git(['rev-parse', '--git-common-dir']).trim()),
        'worktree-clean',
        name,
    );
    const noted = existsSync(branchNote)
        ? readFileSync(branchNote, 'utf8').trim()
        : undefined;
    if (!registered && noted !== undefined) {
        if (noted && git(['branch', '--list', noted]).trim()) branch = noted;
    } else if (!registered && existsSync(folder)) {
        if (!discard)
            throw new Error(
                `Kept ${folder}: Git does not list it as a worktree, and no earlier run of this command left it ` +
                    `(rerun with --discard to throw it away). ${contentsOf(folder)}`,
            );
        log(
            `Git does not list ${folder} and its branch was not noted; delete the branch by hand if it is merged`,
        );
    }

    // A note of another branch, or one older than the worktree's `.git` file, is
    // of an older worktree of this name.
    const gitFile = statSync(join(folder, '.git'), { throwIfNoEntry: false });
    const resumed =
        registered &&
        noted === (branch ?? '') &&
        !(gitFile && gitFile.mtimeMs > statSync(branchNote).mtimeMs);
    if (registered && !discard && existsSync(folder)) {
        const reasons = reasonsToKeep({
            git,
            folder,
            branch,
            head,
            resumed,
        });
        if (reasons.length > 0)
            throw new Error(
                `Kept ${folder} (rerun with --discard to remove it anyway):\n${reasons.join('\n')}`,
            );
    }

    let processes = list();
    if (readRecord(folder)) {
        if (!(await stopDemo(folder, { processes })))
            throw new Error(
                `Kept ${folder}: its demo is still running. Stop it and run the command again.`,
            );
        processes = list();
    }

    const stopped = [];
    for (const p of matchProcesses(processes, folder)) {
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
        // Empty without a branch, so that a rerun still knows the folder.
        mkdirSync(dirname(branchNote), { recursive: true });
        writeFileSync(branchNote, `${branch ?? ''}\n`);
        try {
            git([
                'worktree',
                'remove',
                // Git calls files that the earlier run deleted modified.
                ...(discard || resumed ? ['--force'] : []),
                folder,
            ]);
        } catch (error) {
            // On Windows this can fail to delete the folder, often with
            // "Invalid argument" and nothing holding it; deleting it
            // ourselves works. It also refuses a worktree whose `.git` file is
            // gone, as a killed removal leaves it. Any other failure (a locked
            // worktree, say) stops here, with the worktree still listed.
            if (
                !/Invalid argument|failed to delete|\.git' does not exist/u.test(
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
        if (isMerged(git, `refs/heads/${branch}`)) {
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
    const { repo, git } = openMainFolder();
    try {
        const report = await cleanWorktree({
            repo,
            name,
            discard,
            git,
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
