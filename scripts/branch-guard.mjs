// Claude Code PreToolUse hook (Bash and PowerShell): blocks commands that change the branch of
// the main repository folder, which must stay on `main`. See the worktree rule in
// docs/conventions/always.md. Exit code 2 blocks with the reason on
// stderr. Any failure to decide allows the command.
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
 * Splits a shell command into segments of words, honouring simple quotes.
 * `escape` is the character that keeps a `"` inside double quotes, if any.
 */
export function segments(command, escape) {
    const result = [];
    let words = [];
    let word = '';
    let has = false;
    let quote;
    const endWord = () => {
        if (has) words.push(word);
        word = '';
        has = false;
    };
    const endSegment = () => {
        endWord();
        if (words.length) result.push(words);
        words = [];
    };
    for (let i = 0; i < command.length; i++) {
        const c = command[i];
        if (quote) {
            if (quote === '"' && c === escape && command[i + 1] === '"')
                word += command[++i];
            else if (c === quote) quote = undefined;
            else word += c;
        } else if (c === '"' || c === "'") {
            quote = c;
            has = true;
        } else if (c === '&' || c === '|' || c === ';' || c === '\n') {
            endSegment();
        } else if (c === ' ' || c === '\t') endWord();
        else {
            word += c;
            has = true;
        }
    }
    endSegment();
    return result;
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
 * Decides on a Bash or PowerShell command run in `cwd`. `main` tells whether a directory is
 * a main folder and `pathTest` whether an argument is a file path rather
 * than a commit (both injectable for tests).
 */
export function checkCommand(
    command,
    cwd,
    main = isMainFolder,
    pathTest = isPath,
) {
    let dir = cwd;
    for (const words of segments(command)) {
        const location = locationTarget(words);
        if (location) {
            dir = resolveDir(dir, location);
            continue;
        }
        if (!/^git(\.exe)?$/i.test(words[0])) continue;
        let target = dir;
        let i = 1;
        for (; i < words.length && words[i].startsWith('-'); i++) {
            if (words[i] === '-C')
                target = resolveDir(target, words[++i] ?? '.');
            else if (optionsWithValue.has(words[i])) i++;
        }
        if (
            changesBranch(words[i], words.slice(i + 1), target, pathTest) &&
            main(target)
        )
            return { blocked: true, reason };
    }
    return { blocked: false };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    let input = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) input += chunk;
    try {
        const event = JSON.parse(input);
        const command = event?.tool_input?.command;
        if (typeof command === 'string') {
            const result = checkCommand(command, event.cwd ?? process.cwd());
            if (result.blocked) {
                console.error(result.reason);
                process.exit(2);
            }
        }
    } catch {
        // Not decidable: allow.
    }
}
