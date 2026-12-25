// Claude Code PreToolUse hook (Bash): blocks commands that change the branch of
// the main repository folder, which must stay on `main`. See "Agent workflow
// and token use" in docs/conventions.md. Exit code 2 blocks with the reason on
// stderr. Any failure to decide allows the command.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const reason =
    'Do not switch branches in the main repository folder: it stays on `main` for the user\'s dev and demo runs. Work in a git worktree instead, e.g. `git worktree add -b <branch> .claude/worktrees/<name> <base>` (see the worktree rule in docs/conventions.md, "Agent workflow and token use"). Restoring files with `git checkout -- <path>` is fine.';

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

/** Splits a shell command into segments of words, honouring simple quotes. */
function segments(command) {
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
            if (c === quote) quote = undefined;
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

const optionsWithValue = new Set([
    '-C',
    '-c',
    '--git-dir',
    '--work-tree',
    '--namespace',
]);

/** Whether git `args` (after the subcommand) change the branch. */
function changesBranch(sub, args) {
    if (sub === 'switch') return true;
    if (sub !== 'checkout') return false;
    return !args.includes('--');
}

/**
 * Decides on a Bash command run in `cwd`. `main` tells whether a directory is
 * a main folder (injectable for tests).
 */
export function checkCommand(command, cwd, main = isMainFolder) {
    let dir = cwd;
    for (const words of segments(command)) {
        if (words[0] === 'cd' && words[1]) {
            dir = resolve(dir, words[1]);
            continue;
        }
        if (words[0] !== 'git') continue;
        let target = dir;
        let i = 1;
        for (; i < words.length && words[i].startsWith('-'); i++) {
            if (words[i] === '-C') target = resolve(target, words[++i] ?? '.');
            else if (optionsWithValue.has(words[i])) i++;
        }
        if (changesBranch(words[i], words.slice(i + 1)) && main(target))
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
