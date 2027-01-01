// Claude Code PreToolUse hook (Bash and PowerShell): blocks commands that change the branch of
// the main repository folder, which must stay on `main`, commands that make a
// worktree outside `.claude/worktrees/`, and commands of the main session that
// would leave its shell in a worktree. See the worktree rule in
// docs/conventions/always.md and "Worktrees" in docs/conventions/coordinator.md.
// Exit code 2 blocks with the reason on stderr. Any failure to decide allows
// the command.
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    nestedCommand,
    programName,
    shellCommands,
    withoutPrefixes,
} from './shell-commands.mjs';

export const reason =
    "Do not switch branches in the main repository folder: it stays on `main` for the user's dev and demo runs. Work in a git worktree instead, e.g. `git worktree add -b <branch> .claude/worktrees/<name> <base>` (see the worktree rule in docs/conventions/always.md). Restoring files is fine: if this command restores files, put `--` before the paths (`git checkout -- <path>` or `git checkout <commit> -- <path>`), or use `git restore`.";

export const driftReason =
    'This command would leave your shell in a worktree, and the next commands would run there. Keep the shell in the main repository folder: use `git -C <path>` for git and `( cd <path> && … )` for other commands. PowerShell has no subshell: use `Push-Location <path>; …; Pop-Location` there (see "Worktrees" in docs/conventions/coordinator.md).';

export const placeReason =
    'Create worktrees only at `.claude/worktrees/<name>` in the main repository folder, and write the path out instead of using a variable: `git worktree add -b <branch> .claude/worktrees/<name> <base>`. `ticket:land` and `worktree:clean` only look there (see the worktree rule in docs/conventions/always.md).';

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

/** The main folder of the repository that `dir`, or else `repository`, is in. */
function mainFolderOf(dir, repository) {
    try {
        const common = execFileSync(
            'git',
            [
                ...(repository ? [`--git-dir=${repository}`] : []),
                'rev-parse',
                '--path-format=absolute',
                '--git-common-dir',
            ],
            {
                cwd: dir,
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
                windowsHide: true,
            },
        ).trim();
        return dirname(realpathSync(common));
    } catch {
        return undefined;
    }
}

/**
 * The main folder of the repository that a git command in `dir` works on, with
 * the Git folder `repository` if it names one. Undefined when that is another
 * repository than that of `own`, such as a test's.
 */
export function projectFolder(
    dir,
    repository,
    own = dirname(fileURLToPath(import.meta.url)),
) {
    const folder = mainFolderOf(dir, repository);
    return folder && folder === mainFolderOf(own) ? folder : undefined;
}

/**
 * Resolves `path` against `dir`. On Windows a Git Bash drive path such as
 * `/c/Users` means `C:/Users`, which Node's `resolve` would read as
 * `<current drive>:/c/Users`. A path that starts with a variable, `$(...)` or
 * `~` leads to an unknown folder, not to one in `dir`.
 */
function resolveDir(dir, path) {
    if (/^[$~]/.test(path)) return resolve(dir, `/${path}`);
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

/** Those that also save the current folder for `popd` or `Pop-Location`. */
const pushCommands = new Set(['pushd', 'push-location']);
const popCommands = new Set(['popd', 'pop-location']);

/** PowerShell's parameters, besides the folder, whose value is the next word. */
const valueParameter =
    /^-(?:stackname|erroraction|ea|warningaction|wa|informationaction|infa|progressaction|proga|errorvariable|ev|warningvariable|wv|informationvariable|iv|outvariable|ov|outbuffer|ob|pipelinevariable|pv)$/i;

/** The folder a location command moves to, or undefined if it is unclear. */
function locationTarget(words) {
    for (let i = 1; i < words.length; i++) {
        const word = words[i];
        if (/^-(path|literalpath)$/i.test(word)) return words[i + 1];
        // cmd's `cd /d <folder>`; on its own, `/d` is a drive in Git Bash.
        if (/^\/d$/i.test(word) && i + 1 < words.length) continue;
        if (valueParameter.test(word)) i++;
        else if (word === '-' || !word.startsWith('-')) return word;
    }
    return undefined;
}

/**
 * Where a shell is: its folder, the folders it was in before, and the ones
 * saved by `pushd`, both with the latest last.
 * @typedef {{ dir: string, earlier: string[], saved: string[] }} Place
 */

/**
 * The place after the location command in `words`, or undefined if they are
 * another command or it is unclear where they go.
 * @param {string[]} words
 * @param {Place} place
 * @param {string} shell
 * @returns {Place | undefined}
 */
function nextPlace(words, { dir, earlier, saved }, shell) {
    const name = words[0].toLowerCase();
    const moved = (to, stack = saved) => ({
        dir: to,
        earlier: [...earlier, dir],
        saved: stack,
    });
    if (popCommands.has(name))
        return saved.length
            ? moved(saved.at(-1), saved.slice(0, -1))
            : undefined;
    if (!locationCommands.has(name)) return undefined;
    const target = locationTarget(words);
    const pushes = pushCommands.has(name);
    if (target === '-' && !pushes) {
        if (!earlier.length) return undefined;
        const back = earlier.at(-1);
        // PowerShell goes one step further back each time; Bash goes to and fro.
        return shell === 'PowerShell'
            ? { dir: back, earlier: earlier.slice(0, -1), saved }
            : moved(back);
    }
    if (target)
        return moved(resolveDir(dir, target), pushes ? [...saved, dir] : saved);
    // On its own, `cd` goes to the home folder.
    if (!pushes) return moved(resolveDir(dir, '~'));
    // On its own, PowerShell's saves the folder and Bash's swaps the last two.
    if (shell === 'PowerShell') return { dir, earlier, saved: [...saved, dir] };
    return saved.length
        ? moved(saved.at(-1), [...saved.slice(0, -1), dir])
        : undefined;
}

/**
 * The name of the worktree under `.claude/worktrees/` of the folder `start`
 * that `dir` is in, if any.
 */
function worktreeName(start, dir) {
    const path = relative(start, dir).replaceAll('\\', '/');
    return /^\.claude\/worktrees\/([^/]+)/i.exec(path)?.[1].toLowerCase();
}

/** Options of `git` itself with a value, besides those the guard follows. */
const optionsWithValue = new Set(['-c', '--work-tree', '--namespace']);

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

/**
 * `git checkout` options that create, switch or detach a branch. The short ones
 * may follow others in one word and have their value joined on, as in `-qbfoo`.
 */
const branchOption = /^(?:-[qflm]*[bBdt].*|--orphan|--detach|--track)$/;

/**
 * Whether git `args` (after the subcommand) run in `dir` change the branch.
 * A checkout restores files when it has a `--` with a path after it, `-p`,
 * `.`, a commit followed by paths, or one argument that is a path on disk;
 * otherwise it switches. With `-h`, git only prints help.
 */
function changesBranch(sub, args, dir, pathTest) {
    if (sub !== 'switch' && sub !== 'checkout') return false;
    const dashes = args.indexOf('--');
    const before = dashes < 0 ? args : args.slice(0, dashes);
    if (before.some((arg) => arg === '-h' || arg === '--help')) return false;
    if (sub === 'switch') return true;
    if (dashes >= 0 && dashes < args.length - 1) return false;
    if (before.some((arg) => branchOption.test(arg))) return true;
    if (before.some((arg) => arg === '-p' || arg === '--patch')) return false;
    if (before.some((arg) => arg.startsWith('--pathspec-from-file')))
        return false;
    const names = before.filter((arg) => !arg.startsWith('-') || arg === '-');
    if (names.length !== 1) return false;
    // What stands before a `--` is never a path.
    if (dashes >= 0) return true;
    const [name] = names;
    return !(name === '.' || pathTest(dir, name));
}

/**
 * Whether `git worktree` with `args`, run in `dir`, puts a worktree anywhere
 * but directly in `.claude/worktrees/` of the main folder `project`. A path that
 * starts with a variable leads to an unknown folder, and so counts as elsewhere.
 */
function misplacesWorktree([action, ...args], dir, project) {
    if (action !== 'add' && action !== 'move') return false;
    const names = [];
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '-h' || arg === '--help') return false;
        if (arg === '--') {
            names.push(...args.slice(i + 1));
            break;
        }
        if (action === 'add' && /^(?:-[dfq]*[bB]|--reason)$/.test(arg)) i++;
        else if (!arg.startsWith('-')) names.push(arg);
    }
    const path = action === 'add' ? names[0] : names[1];
    if (!path) return false;
    const place = relative(project, resolveDir(dir, path));
    // A move to the folder itself puts the worktree in it.
    const allowed =
        action === 'add'
            ? /^\.claude\/worktrees\/[^/]+$/i
            : /^\.claude\/worktrees(?:\/[^/]+)?$/i;
    return !allowed.test(place.replaceAll('\\', '/'));
}

/**
 * Decides on a command of the `tool` Bash or PowerShell run in `cwd`. `main`
 * tells whether a directory is a main folder and `pathTest` whether an
 * argument is a file path rather than a commit; `project` gives the main folder
 * of this project for a folder in it (all injectable for tests).
 * `start` is the folder the session was started in, given only when the
 * command's last folder stays the session's own: a command that moves the
 * shell into a worktree of `start` is then blocked. One that starts in that
 * worktree is not, because the EnterWorktree tool puts a session there too.
 */
export function checkCommand(
    command,
    cwd,
    main = isMainFolder,
    pathTest = isPath,
    tool = 'Bash',
    start = '',
    project = projectFolder,
) {
    // The place of each subshell that changed it; others use their parent's.
    const places = new Map();
    const placeOf = (scope) =>
        scope
            ? (places.get(scope) ?? placeOf(scope.parent))
            : { dir: cwd, earlier: [], saved: [] };
    /** Starts `scope` in `dir`, with the history of the scope around it. */
    const startIn = (scope, dir) =>
        places.set(scope, { ...placeOf(scope.parent), dir });
    /**
     * Why a command of `text`, run in the scope `outer` and with the
     * `GIT_DIR` `outerGitDir`, is blocked, or undefined if none is.
     */
    const blockedFor = (text, shell, outer, outerGitDir) => {
        for (const found of shellCommands(text, shell, outer)) {
            const { words, folders, variables } = withoutPrefixes(
                found.words,
                shell,
            );
            if (!words.length) continue;
            let scope = found.scope;
            if (folders.length) {
                // The folder of `env -C` is for this command only.
                const dir = folders.reduce(resolveDir, placeOf(scope).dir);
                scope = { parent: scope };
                startIn(scope, dir);
            }
            const gitDir = variables.get('GIT_DIR') ?? outerGitDir;
            const nested = nestedCommand(words);
            if (nested) {
                const inner = nested.sameShell ? scope : { parent: scope };
                if (nested.folder)
                    startIn(
                        inner,
                        resolveDir(placeOf(scope).dir, nested.folder),
                    );
                const why = blockedFor(nested.text, nested.tool, inner, gitDir);
                if (why) return why;
                continue;
            }
            const place = placeOf(scope);
            const next = nextPlace(words, place, shell);
            if (next) {
                places.set(scope, next);
                continue;
            }
            if (programName(words[0]) !== 'git') continue;
            let target = place.dir;
            // The option wins over the variable.
            let repository = gitDir;
            let i = 1;
            for (; i < words.length && words[i].startsWith('-'); i++) {
                if (words[i] === '-C')
                    target = resolveDir(target, words[++i] ?? '.');
                else if (words[i] === '--git-dir') repository = words[++i];
                else if (words[i].startsWith('--git-dir='))
                    repository = words[i].slice('--git-dir='.length);
                else if (optionsWithValue.has(words[i])) i++;
            }
            if (words[i] === 'worktree') {
                const folder = project(
                    target,
                    repository && resolveDir(target, repository),
                );
                if (
                    folder &&
                    misplacesWorktree(words.slice(i + 1), target, folder)
                )
                    return placeReason;
            }
            if (
                changesBranch(words[i], words.slice(i + 1), target, pathTest) &&
                (main(target) ||
                    (repository && main(resolveDir(target, repository))))
            )
                return reason;
        }
        return undefined;
    };
    const session = {};
    const found = blockedFor(command, tool, session);
    if (found) return { blocked: true, reason: found };
    if (start) {
        const entered = worktreeName(start, placeOf(session).dir);
        if (entered && entered !== worktreeName(start, cwd))
            return { blocked: true, reason: driftReason };
    }
    return { blocked: false };
}

/**
 * The folder the session of a hook `event` was started in, when the command
 * can move the session's shell. A subagent's input has an `agent_id`, and
 * neither its folder changes nor those of a background command outlast the
 * command.
 */
function sessionStart(event) {
    return event.agent_id || event.tool_input.run_in_background
        ? undefined
        : process.env.CLAUDE_PROJECT_DIR;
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
                sessionStart(event),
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
