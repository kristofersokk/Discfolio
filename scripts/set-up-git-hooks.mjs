// Points Git's core.hooksPath at the committed .githooks folder. Runs from the
// package's `prepare` script, so `npm ci` sets the hooks up. The path is
// relative, so each worktree runs its own hooks, and a checkout without the
// folder has none.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';

const hooksPath = '.githooks';

// Returns a message when the hooks could not be set up and the reader should
// know. Without a git program, or a repository whose root is `directory`, there
// is nothing to set up.
/**
 * @param {string} directory
 * @param {{ env?: NodeJS.ProcessEnv, git?: string }} [options]
 * @returns {string | undefined}
 */
export function setUpGitHooks(
    directory,
    { env = process.env, git = 'git' } = {},
) {
    const ownEnv = { ...env };
    const run = (...args) =>
        execFileSync(git, args, {
            cwd: directory,
            env: ownEnv,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
            windowsHide: true,
        }).trim();
    let current;
    try {
        // Inherited variables such as GIT_DIR would name another repository.
        for (const name of run('rev-parse', '--local-env-vars').split(/\s+/u))
            delete ownEnv[name];
        const root = run('rev-parse', '--show-toplevel');
        if (realpathSync.native(root) !== realpathSync.native(directory))
            return undefined;
    } catch {
        return undefined;
    }
    try {
        current = run('config', '--get', 'core.hooksPath');
    } catch {
        // Exits with 1 when the setting is not there.
        current = undefined;
    }
    if (current === hooksPath) return undefined;
    if (current !== undefined)
        return `Git hooks not set up: core.hooksPath is already "${current}". Run the checks in ${hooksPath}/ from there, or unset it and run npm ci again.`;
    try {
        run('config', '--local', 'core.hooksPath', hooksPath);
    } catch (error) {
        return `Git hooks not set up: git config failed (${error.message}).`;
    }
    return undefined;
}

// What the `prepare` script calls.
export function main() {
    const message = setUpGitHooks(process.cwd());
    if (message) console.warn(message);
}
