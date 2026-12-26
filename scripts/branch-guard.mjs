// Claude Code PreToolUse hook (Bash and PowerShell): blocks commands that change the branch of
// the main repository folder, which must stay on `main`. See the worktree rule in
// docs/conventions/always.md. Exit code 2 blocks with the reason on
// stderr. Any failure to decide allows the command.
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    nestedCommand,
    programName,
    shellCommands,
    withoutPrefixes,
} from './shell-commands.mjs';

export const reason =
    "Do not switch branches in the main repository folder: it stays on `main` for the user's dev and demo runs. Work in a git worktree instead, e.g. `git worktree add -b <branch> .claude/worktrees/<name> <base>` (see the worktree rule in docs/conventions/always.md). Restoring files is fine: if this command restores files, put `--` before the paths (`git checkout -- <path>` or `git checkout <commit> -- <path>`), or use `git restore`.";

/** True when `dir` is inside a repository's main working folder (not a linked worktree). */
export function isMainFolder(dir) {
    try {
        const [gitDir, common] = execFileSync(
            'git',
            ['rev-parse', '--absolute-git-dir', '--git-common-dir'],
            {
                cwd: dir,
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
                windowsHide: true,
            },
        )
            .trim()
            .split('\n');
        if (!gitDir || !common) return false;
        const real = (path) => realpathSync(resolve(dir, path)).toLowerCase();
        return real(gitDir) === real(common);
    } catch {
        return false;
    }
}

/**
 * Resolves `path` against `dir`. On Windows a Git Bash drive path such as
 * `/c/Users` means `C:/Users`, which Node's `resolve` would read as
 * `<current drive>:/c/Users`.
 */
function resolveDir(dir, path) {
    const drive = /^\/([a-z])(?=\/|$)/i;
    if (process.platform === 'win32' && drive.test(path))
        return resolve(
            path.replace(drive, (_, letter) => `${letter.toUpperCase()}:/`),
        );
    return resolve(dir, path);
}

/** Bash and PowerShell commands that change the current folder. */
const locationCommands = new Set([
    'cd',
    'chdir',
    'pushd',
    'set-location',
    'sl',
    'push-location',
]);

/** The folder a location command moves to, or undefined if it is unclear. */
function locationTarget(words) {
    if (!locationCommands.has(words[0].toLowerCase())) return undefined;
    for (let i = 1; i < words.length; i++) {
        const word = words[i];
        if (/^-(path|literalpath)$/i.test(word)) return words[i + 1];
        // cmd's `cd /d <folder>`; on its own, `/d` is a drive in Git Bash.
        if (/^\/d$/i.test(word) && i + 1 < words.length) continue;
        if (!word.startsWith('-')) return word;
    }
    return undefined;
}

const optionsWithValue = new Set([
    '-C',
    '-c',
    '--git-dir',
    '--work-tree',
    '--namespace',
]);

/** True when `arg` names a file or folder in `dir` and not a commit. */
export function isPath(dir, arg) {
    if (!existsSync(resolve(dir, arg))) return false;
    try {
        execFileSync(
            'git',
            ['rev-parse', '--verify', '--quiet', `${arg}^{commit}`],
            { cwd: dir, stdio: 'ignore', windowsHide: true },
        );
        return false;
    } catch {
        return true;
    }
}

/** `git checkout` options that create, switch or detach a branch. */
const branchOptions = new Set([
    '-b',
    '-B',
    '--orphan',
    '--detach',
    '-t',
    '--track',
]);

/**
 * Whether git `args` (after the subcommand) run in `dir` change the branch.
 * A checkout restores files when it has `--`, `-p`, `.`, a commit followed by
 * paths, or one argument that is a path on disk; otherwise it switches.
 */
function changesBranch(sub, args, dir, pathTest) {
    if (sub === 'switch') return true;
    if (sub !== 'checkout') return false;
    if (args.includes('--')) return false;
    if (args.some((arg) => branchOptions.has(arg))) return true;
    if (args.some((arg) => arg === '-p' || arg === '--patch')) return false;
    if (args.some((arg) => arg.startsWith('--pathspec-from-file')))
        return false;
    const names = args.filter((arg) => !arg.startsWith('-') || arg === '-');
    if (names.length !== 1) return false;
    const [name] = names;
    return !(name === '.' || pathTest(dir, name));
}

/**
 * Decides on a command of the `tool` Bash or PowerShell run in `cwd`. `main`
 * tells whether a directory is a main folder and `pathTest` whether an
 * argument is a file path rather than a commit (both injectable for tests).
 */
export function checkCommand(
    command,
    cwd,
    main = isMainFolder,
    pathTest = isPath,
    tool = 'Bash',
) {
    // The folder of each subshell that changed it; others use their parent's.
    const dirs = new Map();
    const dirOf = (scope) =>
        scope ? (dirs.get(scope) ?? dirOf(scope.parent)) : cwd;
    /**
     * Whether a command of `text`, run in the scope `outer` and with the
     * `GIT_DIR` `outerGitDir`, is blocked.
     */
    const blocks = (text, shell, outer, outerGitDir) => {
        for (const found of shellCommands(text, shell, outer)) {
            const { words, folders, variables } = withoutPrefixes(
                found.words,
                shell,
            );
            if (!words.length) continue;
            let scope = found.scope;
            if (folders.length) {
                // The folder of `env -C` is for this command only.
                const dir = folders.reduce(resolveDir, dirOf(scope));
                scope = { parent: scope };
                dirs.set(scope, dir);
            }
            const gitDir = variables.get('GIT_DIR') ?? outerGitDir;
            const nested = nestedCommand(words);
            if (nested) {
                const inner = nested.sameShell ? scope : { parent: scope };
                if (nested.folder)
                    dirs.set(inner, resolveDir(dirOf(scope), nested.folder));
                if (blocks(nested.text, nested.tool, inner, gitDir))
                    return true;
                continue;
            }
            const dir = dirOf(scope);
            const location = locationTarget(words);
            if (location) {
                dirs.set(scope, resolveDir(dir, location));
                continue;
            }
            if (programName(words[0]) !== 'git') continue;
            let target = dir;
            let i = 1;
            for (; i < words.length && words[i].startsWith('-'); i++) {
                if (words[i] === '-C')
                    target = resolveDir(target, words[++i] ?? '.');
                else if (optionsWithValue.has(words[i])) i++;
            }
            if (
                changesBranch(words[i], words.slice(i + 1), target, pathTest) &&
                (main(target) || (gitDir && main(resolveDir(target, gitDir))))
            )
                return true;
        }
        return false;
    };
    return blocks(command, tool, {})
        ? { blocked: true, reason }
        : { blocked: false };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    let input = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) input += chunk;
    try {
        const event = JSON.parse(input);
        const command = event?.tool_input?.command;
        if (typeof command === 'string') {
            const result = checkCommand(
                command,
                event.cwd ?? process.cwd(),
                isMainFolder,
                isPath,
                event.tool_name,
            );
            if (result.blocked) {
                console.error(result.reason);
                process.exit(2);
            }
        }
    } catch {
        // Not decidable: allow.
    }
}
