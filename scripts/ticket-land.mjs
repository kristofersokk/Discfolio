// Usage: npm run ticket:land -- <worktree> [--into <branch>] [--next <name> <branch>]
// Lands the finished ticket in `.claude/worktrees/<worktree>`: fast-forwards
// its integration branch to the ticket's branch, removes the worktree as
// `npm run worktree:clean` does and, with `--next`, creates the worktree
// `<name>` on the new branch `<branch>` at the integration branch's new tip.
// The integration branch of `ticket/NN-MM` is the only `integration/NN-*`;
// `--into` names it when that is unclear. Everything that can be checked is
// checked before anything changes, also that the branch has commits, since one
// without them looks landed although an agent may be at work there. A step that fails stops the rest. After
// a cleanup that failed, the same command goes on where it stopped.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    assertWorktreeName,
    cleanWorktree,
    hasOwnCommits,
    isSameFolder,
    listWorktrees,
    openMainFolder,
} from './worktree-clean.mjs';

const usage =
    'Usage: npm run ticket:land -- <worktree> [--into <branch>] [--next <name> <branch>]';

const integrationPrefix = 'integration/';

/** The integration branches whose name starts with `prefix`. */
const branchesFrom = (git, prefix) =>
    git([
        'for-each-ref',
        '--format=%(refname:lstrip=2)',
        `refs/heads/${integrationPrefix}`,
    ])
        .split(/\r?\n/u)
        .filter((name) => name && name.startsWith(prefix));

function isAncestor(git, branch, of) {
    try {
        git([
            'merge-base',
            '--is-ancestor',
            `refs/heads/${branch}`,
            `refs/heads/${of}`,
        ]);
        return true;
    } catch (error) {
        if (error.status === 1) return false;
        throw error;
    }
}

/** The integration branch that `branch` lands in. */
function findIntegrationBranch(git, branch, into) {
    if (into !== undefined) {
        if (!branchesFrom(git, integrationPrefix).includes(into))
            throw new Error(
                `There is no local branch ${into} under ${integrationPrefix}`,
            );
        return into;
    }
    const number = /^ticket\/(\d+)-/u.exec(branch)?.[1];
    if (!number)
        throw new Error(
            `The name of ${branch} does not tell its integration branch, as ticket/NN-MM does. Name it with --into <branch>.`,
        );
    const prefix = `${integrationPrefix}${number}-`;
    const found = branchesFrom(git, prefix);
    if (found.length !== 1)
        throw new Error(
            `${found.length === 0 ? `There is no ${prefix}* branch` : `Several branches could be the one: ${found.join(', ')}`}. ` +
                `Name the integration branch of ${branch} with --into <branch>.`,
        );
    return found[0];
}

/** Refuses a next worktree that Git could not create. */
function assertCreatable(git, folder, { name, branch }) {
    assertWorktreeName(name);
    if (
        existsSync(folder) ||
        listWorktrees(git).some(({ path }) => isSameFolder(path, folder))
    )
        throw new Error(`The next worktree ${folder} already exists.`);
    try {
        git(['check-ref-format', `refs/heads/${branch}`]);
    } catch (error) {
        throw new Error(`Not a valid branch name: ${branch}`, {
            cause: error,
        });
    }
    if (git(['branch', '--list', branch]).trim())
        throw new Error(`The next branch ${branch} already exists.`);
}

/** The worktree that has the branch `integration` checked out, if any. */
const holderOf = (git, integration) =>
    listWorktrees(git).find((w) => w.branch === integration);

/** Moves `integration` to `branch`, in the worktree that has it, if any. */
function fastForward(git, integration, branch) {
    const holder = holderOf(git, integration);
    try {
        git(
            holder
                ? [
                      '-C',
                      holder.path,
                      'merge',
                      '--quiet',
                      '--ff-only',
                      `refs/heads/${branch}`,
                  ]
                : // Unlike `git branch -f`, this refuses to drop commits.
                  [
                      'fetch',
                      '--quiet',
                      '--no-tags',
                      '--no-write-fetch-head',
                      '--no-auto-maintenance',
                      '.',
                      `refs/heads/${branch}:refs/heads/${integration}`,
                  ],
        );
    } catch (error) {
        throw new Error(
            `Could not fast-forward ${integration}${holder ? ` in ${holder.path}` : ''} to ${branch}, so nothing was cleaned or created.\n${error.message}`,
            { cause: error },
        );
    }
}

/**
 * @param {{
 *   repo: string,
 *   name: string,
 *   into?: string,
 *   next?: { name: string, branch: string },
 *   git: (args: string[]) => string,
 *   log?: (message: string) => void,
 * } & Partial<Parameters<typeof cleanWorktree>[0]>} options `repo` is the main
 *   folder, `into` the integration branch when the ticket's branch does not
 *   tell it. Any other option goes to `cleanWorktree`.
 */
export async function landTicket({
    repo,
    name,
    into,
    next,
    git,
    log = () => {},
    ...cleanOptions
}) {
    assertWorktreeName(name);
    const folderOf = (worktree) => join(repo, '.claude', 'worktrees', worktree);
    const folder = folderOf(name);
    const cleanCommand = `npm run worktree:clean -- ${name}`;

    const worktree = listWorktrees(git).find(({ path }) =>
        isSameFolder(path, folder),
    );
    if (!worktree)
        throw new Error(
            `Git lists no worktree ${folder}. If an earlier cleanup of it stopped halfway, finish it with: ${cleanCommand}`,
        );
    // Git would answer for the main folder without it.
    if (!existsSync(join(folder, '.git')))
        throw new Error(
            `${folder} has no .git file, so Git cannot tell what is uncommitted. If an earlier cleanup of it stopped halfway, finish it with: ${cleanCommand}`,
        );
    const { branch } = worktree;
    if (!branch)
        throw new Error(
            `${folder} has no branch checked out. Finish its rebase, or check out the ticket's branch, and run the command again.`,
        );
    if (branch === 'main' || branch.startsWith(integrationPrefix))
        throw new Error(`${branch} is not a ticket's branch.`);
    const integration = findIntegrationBranch(git, branch, into);
    // An earlier run may have stopped after this step.
    const landed = isAncestor(git, branch, integration);
    if (landed && !hasOwnCommits(git, branch))
        throw new Error(
            `Kept ${folder}: Git's log of its branch ${branch} shows no commit made on it, so there is nothing to land and someone may have just started there. ` +
                `Check the name. To throw the worktree and the branch away: ${cleanCommand} --discard`,
        );

    const dirty = git(['-C', folder, 'status', '--porcelain']).trimEnd();
    if (dirty)
        throw new Error(
            `Commit the uncommitted or untracked files of ${folder} first, or remove them:\n${dirty}` +
                (landed
                    ? `\nIf an earlier cleanup deleted them, finish it with: ${cleanCommand}`
                    : ''),
        );
    if (!landed && !isAncestor(git, integration, branch))
        throw new Error(
            `${integration} has commits that ${branch} lacks, so it cannot be fast-forwarded. ` +
                `Merge ${integration} into ${branch} in ${folder}, run the check there and run the command again.`,
        );
    if (next) assertCreatable(git, folderOf(next.name), next);
    const createCommand =
        next &&
        `git worktree add -b ${next.branch} "${folderOf(next.name)}" ${integration}`;
    // The cleanup would refuse this branch after the fast-forward.
    if (!landed && !hasOwnCommits(git, branch)) {
        const holder = holderOf(git, integration);
        const steps = [
            holder
                ? `git -C "${holder.path}" merge --ff-only refs/heads/${branch}`
                : `git fetch . refs/heads/${branch}:refs/heads/${integration}`,
            `${cleanCommand} --discard`,
            createCommand,
        ].filter(Boolean);
        throw new Error(
            `Kept ${folder}: ${integration} lacks commits of its branch ${branch}, but Git's log of the branch shows no commit made on it. ` +
                'Either the branch was created from one that already had them and someone may have just started there, or its log has expired. ' +
                `If they are the finished ticket, land it by hand:\n${steps.join('\n')}`,
        );
    }

    if (landed) log(`${integration} already contains ${branch}`);
    else {
        fastForward(git, integration, branch);
        log(`fast-forwarded ${integration} to ${branch}`);
    }

    const createArgs = next && [
        'worktree',
        'add',
        '-b',
        next.branch,
        folderOf(next.name),
        `refs/heads/${integration}`,
    ];
    try {
        await cleanWorktree({ ...cleanOptions, repo, name, git, log });
    } catch (error) {
        const listed = listWorktrees(git).some(({ path }) =>
            isSameFolder(path, folder),
        );
        throw new Error(
            `${integration} now contains ${branch}, but cleaning its worktree failed${next ? `, so ${next.name} was not created` : ''}:\n${error.message}\n` +
                (listed
                    ? `Fix that and run npm run ticket:land for ${name} again.`
                    : `Fix that and run: ${cleanCommand}${next ? `\nthen: ${createCommand}` : ''}`),
            { cause: error },
        );
    }
    log(`removed ${folder}`);

    if (createArgs) {
        try {
            git(createArgs);
        } catch (error) {
            throw new Error(
                `${branch} has landed in ${integration}, but creating the next worktree failed. Fix that and run: ${createCommand}\n${error.message}`,
                { cause: error },
            );
        }
        log(
            `created ${folderOf(next.name)} on ${next.branch} at ${integration}`,
        );
    }
}

/** The options in `args`, or undefined when they do not fit the usage. */
function readArguments(args) {
    const rest = [...args];
    const options = {};
    while (rest.length > 0) {
        const arg = rest.shift();
        const count = { '--into': 1, '--next': 2 }[arg] ?? 0;
        const values = rest.splice(0, count);
        if (
            values.length < count ||
            values.some((value) => value.startsWith('-'))
        )
            return undefined;
        if (arg === '--into') options.into = values[0];
        else if (arg === '--next')
            options.next = { name: values[0], branch: values[1] };
        else if (arg.startsWith('-') || options.name) return undefined;
        else options.name = arg;
    }
    return options.name ? options : undefined;
}

async function main() {
    const options = readArguments(process.argv.slice(2));
    if (!options) {
        console.error(usage);
        process.exit(2);
    }
    try {
        await landTicket({
            ...openMainFolder(),
            ...options,
            log: (message) => console.log(message),
        });
    } catch (error) {
        console.error(error.message);
        process.exit(1);
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
