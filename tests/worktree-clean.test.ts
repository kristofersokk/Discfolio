import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { cleanWorktree, matchProcesses } = (await import(
    new URL('../scripts/worktree-clean.mjs', import.meta.url).href
)) as typeof import('../scripts/worktree-clean.mjs');

function git(cwd: string, ...args: string[]) {
    return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
    });
}

test('matchProcesses picks processes whose command line or folder is inside the worktree', () => {
    const folder = 'C:\\repo\\.claude\\worktrees\\25-03';
    const matched = matchProcesses(
        [
            {
                pid: 1,
                commandLine: `node C:/repo/.claude/worktrees/25-03/node_modules/next/dist/bin/next dev`,
            },
            {
                pid: 2,
                commandLine: 'node c:\\REPO\\.claude\\worktrees\\25-03\\x.js',
            },
            {
                pid: 3,
                commandLine: 'node C:/repo/.claude/worktrees/25-031/x.js',
            },
            {
                pid: 4,
                commandLine: 'node C:/repo/.claude/worktrees/25-04/x.js',
            },
            { pid: 5, commandLine: 'node server.js', cwd: `${folder}\\sub` },
            { pid: 6, commandLine: 'node C:/repo/server.js' },
            { pid: 7, commandLine: `node ${folder}/y.js` },
            {
                pid: 8,
                commandLine:
                    'bash -c "cd /c/repo/.claude/worktrees/25-03 && npm run demo"',
            },
            {
                pid: 9,
                commandLine: 'node /c/repo/.claude/worktrees/25-031/x.js',
            },
        ],
        folder,
        7,
    ).map((p) => p.pid);
    assert.deepEqual(matched, [1, 2, 5, 8]);
});

test('matchProcesses leaves out the ancestors of the current process', () => {
    const folder = 'C:\\repo\\.claude\\worktrees\\25-03';
    const matched = matchProcesses(
        [
            { pid: 10, ppid: 1, commandLine: `Code.exe ${folder}` },
            { pid: 11, ppid: 10, commandLine: 'claude' },
            { pid: 12, ppid: 11, commandLine: `node ${folder}/clean.mjs` },
            { pid: 13, ppid: 1, commandLine: `node ${folder}/demo.mjs` },
        ],
        folder,
        12,
    ).map((p) => p.pid);
    assert.deepEqual(matched, [13]);
});

function setup() {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'wt-clean-')));
    git(root, 'init', '-q', '-b', 'main');
    git(root, 'config', 'user.email', 't@example.com');
    git(root, 'config', 'user.name', 't');
    writeFileSync(join(root, 'a.txt'), 'a');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'init');
    git(root, 'branch', 'integration/9-x');
    mkdirSync(join(root, '.claude', 'worktrees'), { recursive: true });
    return root;
}

function addWorktree(root: string, name: string, branch: string) {
    const folder = join(root, '.claude', 'worktrees', name);
    git(root, 'worktree', 'add', '-q', '-b', branch, folder, 'main');
    return folder;
}

const noProcesses = () => [];

test('removes the worktree, falls back to deleting the folder when git fails, and deletes a branch merged into an integration branch', () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't1', '9/01-t1');
        writeFileSync(join(folder, 'b.txt'), 'b');
        git(folder, 'add', '.');
        git(folder, 'commit', '-qm', 'work');
        // Merge into the integration branch only, not main.
        git(root, 'branch', '-f', 'integration/9-x', '9/01-t1');
        const killed: number[] = [];
        const report = cleanWorktree({
            repo: root,
            name: 't1',
            listProcesses: () => [
                { pid: 4242, commandLine: `node ${folder}/server.js` },
            ],
            kill: (pid: number) => killed.push(pid),
            git: (args: string[]) => {
                if (args[0] === 'worktree' && args[1] === 'remove')
                    throw new Error('error: Invalid argument');
                return git(root, ...args);
            },
        });
        assert.deepEqual(killed, [4242]);
        assert.equal(existsSync(folder), false);
        assert.doesNotMatch(git(root, 'worktree', 'list'), /t1/);
        assert.equal(git(root, 'branch', '--list', '9/01-t1').trim(), '');
        assert.equal(report.branch, '9/01-t1');
        assert.equal(report.branchDeleted, true);
        assert.equal(report.usedFallback, true);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('keeps a branch that is not merged anywhere', () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't2', '9/02-t2');
        writeFileSync(join(folder, 'c.txt'), 'c');
        git(folder, 'add', '.');
        git(folder, 'commit', '-qm', 'unmerged');
        const report = cleanWorktree({
            repo: root,
            name: 't2',
            listProcesses: noProcesses,
            kill: () => {},
            git: (args: string[]) => git(root, ...args),
        });
        assert.equal(existsSync(folder), false);
        assert.equal(report.usedFallback, false);
        assert.equal(report.branchDeleted, false);
        assert.equal(
            git(root, 'branch', '--list', '9/02-t2').trim() !== '',
            true,
        );
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('keeps an integration branch that is not merged into main', () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 'integration-9', 'integration/9-y');
        writeFileSync(join(folder, 'd.txt'), 'd');
        git(folder, 'add', '.');
        git(folder, 'commit', '-qm', 'epic work');
        const report = cleanWorktree({
            repo: root,
            name: 'integration-9',
            listProcesses: noProcesses,
            kill: () => {},
            git: (args: string[]) => git(root, ...args),
        });
        assert.equal(report.branchDeleted, false);
        assert.notEqual(
            git(root, 'branch', '--list', 'integration/9-y').trim(),
            '',
        );
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('keeps a worktree with uncommitted work and names the files, unless told to discard', () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't3', '9/03-t3');
        writeFileSync(join(folder, 'loose.txt'), 'x');
        const killed: number[] = [];
        const run = (discard: boolean) =>
            cleanWorktree({
                repo: root,
                name: 't3',
                discard,
                listProcesses: () => [
                    { pid: 4243, commandLine: `node ${folder}/server.js` },
                ],
                kill: (pid: number) => killed.push(pid),
                git: (args: string[]) => git(root, ...args),
            });
        assert.throws(() => run(false), /uncommitted.*loose\.txt/su);
        assert.ok(existsSync(join(folder, 'loose.txt')));
        assert.deepEqual(killed, []);

        run(true);
        assert.equal(existsSync(folder), false);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('rethrows a removal failure other than "Invalid argument" and keeps the folder', () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't4', '9/04-t4');
        assert.throws(
            () =>
                cleanWorktree({
                    repo: root,
                    name: 't4',
                    listProcesses: noProcesses,
                    kill: () => {},
                    git: (args: string[]) => {
                        if (args[0] === 'worktree' && args[1] === 'remove')
                            throw new Error(
                                'fatal: cannot remove a locked working tree',
                            );
                        return git(root, ...args);
                    },
                }),
            /locked/u,
        );
        assert.ok(existsSync(folder));
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('rejects a name that is not a plain folder name', () => {
    assert.throws(
        () =>
            cleanWorktree({
                repo: 'x',
                name: '../main',
                listProcesses: noProcesses,
                kill: () => {},
                git: () => '',
            }),
        /worktree name/u,
    );
});
