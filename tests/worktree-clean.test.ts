import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { cleanWorktree, matchProcesses } = (await import(
    new URL('../scripts/worktree-clean.mjs', import.meta.url).href
)) as typeof import('../scripts/worktree-clean.mjs');
const { pidAlive } = (await import(
    new URL('../scripts/processes.mjs', import.meta.url).href
)) as typeof import('../scripts/processes.mjs');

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

test('matchProcesses ignores a folder whose path only ends like the worktree', () => {
    const folder = '/repo/.claude/worktrees/25-03';
    const matches = (commandLine: string, of = folder) =>
        matchProcesses([{ pid: 1, commandLine }], of, 0).length === 1;
    for (const other of [
        '/mnt/backup/repo/.claude/worktrees/25-03/x',
        'node /mnt/backup/repo/.claude/worktrees/25-03/x',
        'rsync host:/repo/.claude/worktrees/25-03/x',
    ])
        assert.equal(matches(other), false, other);
    for (const own of [
        '/repo/.claude/worktrees/25-03/x',
        'node /repo/.claude/worktrees/25-03/x',
        'node "/repo/.claude/worktrees/25-03/x"',
        "node '/repo/.claude/worktrees/25-03'",
        'node --dir=/repo/.claude/worktrees/25-03 x',
        'bash -c (/repo/.claude/worktrees/25-03/x)',
        'node --import file:///repo/.claude/worktrees/25-03/x.mjs',
        // The first mention is another folder, the second is this one.
        'cp /mnt/repo/.claude/worktrees/25-03/x /repo/.claude/worktrees/25-03/x',
    ])
        assert.equal(matches(own), true, own);
    const windowsFolder = String.raw`C:\repo\.claude\worktrees\25-03`;
    for (const own of [
        'node --import file:///C:/repo/.claude/worktrees/25-03/x.mjs',
        String.raw`\\?\C:\repo\.claude\worktrees\25-03\x.exe`,
        'bash -c "(/c/repo/.claude/worktrees/25-03/x)"',
    ])
        assert.equal(matches(own, windowsFolder), true, own);
});

test('matchProcesses compares a working folder as a whole path', () => {
    const folder = '/repo/.claude/worktrees/25-03';
    const matches = (cwd: string, of = folder) =>
        matchProcesses([{ pid: 1, commandLine: 'node', cwd }], of, 0).length ===
        1;
    for (const other of [
        `${folder} (copy)`,
        `${folder} (copy)/src`,
        `${folder} (copy) (deleted)`,
        `/mnt/backup${folder}`,
        `/mnt/my backup ${folder}`,
    ])
        assert.equal(matches(other), false, other);
    for (const own of [
        folder,
        `${folder}/`,
        `${folder}/src`,
        `${folder} (deleted)`,
        `${folder}/src (deleted)`,
    ])
        assert.equal(matches(own), true, own);
    assert.equal(
        matches(
            '/c/repo/.claude/worktrees/25-03/src',
            String.raw`C:\repo\.claude\worktrees\25-03`,
        ),
        true,
    );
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

/** A worktree on a new branch that has no commit of its own yet. */
function addFreshWorktree(root: string, name: string, branch: string) {
    const folder = join(root, '.claude', 'worktrees', name);
    git(root, 'worktree', 'add', '-q', '-b', branch, folder, 'main');
    return folder;
}

/** A worktree on a new branch whose one commit has landed in `main`. */
function addWorktree(root: string, name: string, branch: string) {
    const folder = addFreshWorktree(root, name, branch);
    git(folder, 'commit', '-q', '--allow-empty', '-m', `work of ${name}`);
    git(root, 'merge', '-q', '--ff-only', branch);
    return folder;
}

const noProcesses = () => [];

test('removes the worktree, falls back to deleting the folder when git fails, and deletes a branch merged into an integration branch', async () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't1', '9/01-t1');
        writeFileSync(join(folder, 'b.txt'), 'b');
        git(folder, 'add', '.');
        git(folder, 'commit', '-qm', 'work');
        // Merge into the integration branch only, not main.
        git(root, 'branch', '-f', 'integration/9-x', '9/01-t1');
        const killed: number[] = [];
        const report = await cleanWorktree({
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
        assert.doesNotMatch(git(root, 'worktree', 'list'), /\[9\/01-t1\]/u);
        assert.equal(git(root, 'branch', '--list', '9/01-t1').trim(), '');
        assert.equal(report.branch, '9/01-t1');
        assert.equal(report.branchDeleted, true);
        assert.equal(report.usedFallback, true);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('keeps a worktree whose branch is not merged, unless told to discard, and then still keeps the branch', async () => {
    const root = setup();
    try {
        for (const [name, branch] of [
            ['t2', '9/02-t2'],
            ['integration-9', 'integration/9-y'],
        ] as const) {
            const folder = addWorktree(root, name, branch);
            recordDemo(root, folder, 4247);
            git(folder, 'commit', '-q', '--allow-empty', '-m', 'unmerged');
            // A tag of the same name must not be taken for the branch.
            git(root, 'tag', branch, 'main');
            const stopped: (number | string)[] = [];
            const run = (discard: boolean) =>
                cleanWorktree({
                    repo: root,
                    name,
                    discard,
                    listProcesses: () => [
                        { pid: 4248, commandLine: `node ${folder}/server.js` },
                    ],
                    kill: (pid: number) => stopped.push(pid),
                    stopDemo: async () => {
                        stopped.push('demo');
                        return true;
                    },
                    git: (args: string[]) => git(root, ...args),
                });
            await assert.rejects(run(false), (error: Error) => {
                assert.match(error.message, /not merged into main/u);
                assert.ok(error.message.includes(branch));
                assert.match(error.message, /--discard/u);
                return true;
            });
            assert.ok(existsSync(join(folder, '.scratch', 'demo.json')));
            assert.match(git(folder, 'status', '-sb'), /^## /u);
            assert.deepEqual(stopped, []);

            const report = await run(true);
            assert.deepEqual(stopped, ['demo', 4248]);
            assert.equal(existsSync(folder), false);
            assert.equal(report.branchDeleted, false);
            assert.notEqual(git(root, 'branch', '--list', branch).trim(), '');
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('names the uncommitted files of an unmerged worktree too', async () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't14', '9/14-t14');
        git(folder, 'commit', '-q', '--allow-empty', '-m', 'unmerged');
        writeFileSync(join(folder, 'loose.txt'), 'x');
        await assert.rejects(
            cleanWorktree({
                repo: root,
                name: 't14',
                listProcesses: noProcesses,
                git: (args: string[]) => git(root, ...args),
            }),
            /not merged.*loose\.txt/su,
        );
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('keeps a worktree without a branch whose commits are not merged', async () => {
    const root = setup();
    try {
        const folder = join(root, '.claude', 'worktrees', 't15');
        git(root, 'worktree', 'add', '-q', '--detach', folder, 'main');
        git(folder, 'commit', '-q', '--allow-empty', '-m', 'unmerged');
        await assert.rejects(
            cleanWorktree({
                repo: root,
                name: 't15',
                listProcesses: noProcesses,
                git: (args: string[]) => git(root, ...args),
            }),
            /not merged/u,
        );
        assert.ok(existsSync(folder));
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

/** Stops a cleanup inside `git worktree remove`, as a killed command does. */
async function stopHalfway(
    root: string,
    name: string,
    discard: boolean,
    deleteSome: () => void,
) {
    // The note of the branch is only deleted when Git refuses, so it is put
    // back as a killed run leaves it.
    const note = join(root, '.git', 'worktree-clean', name);
    let noted = '';
    await assert.rejects(
        cleanWorktree({
            repo: root,
            name,
            discard,
            listProcesses: noProcesses,
            git: (args: string[]) => {
                if (args[0] !== 'worktree' || args[1] !== 'remove')
                    return git(root, ...args);
                noted = readFileSync(note, 'utf8');
                deleteSome();
                throw new Error('killed');
            },
        }),
        /killed/u,
    );
    writeFileSync(note, noted);
}

test('a rerun finishes a removal that was killed while Git deleted the files', async () => {
    const root = setup();
    try {
        for (const [name, merged, gone] of [
            ['t16', true, '.git'],
            ['t17', false, '.git'],
            ['t18', true, 'a.txt'],
        ] as const) {
            const branch = `9/${name}`;
            const folder = addWorktree(root, name, branch);
            if (!merged)
                git(folder, 'commit', '-q', '--allow-empty', '-m', 'more');
            await stopHalfway(root, name, !merged, () =>
                rmSync(join(folder, gone)),
            );
            const report = await cleanWorktree({
                repo: root,
                name,
                listProcesses: noProcesses,
                git: (args: string[]) => git(root, ...args),
            });
            assert.equal(existsSync(folder), false);
            assert.ok(!git(root, 'worktree', 'list').includes(name));
            assert.equal(report.branchDeleted, merged);
            assert.equal(
                git(root, 'branch', '--list', branch).trim() === '',
                merged,
            );
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a worktree without its .git file that no earlier run left is kept, unless told to discard', async () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't19', '9/19-t19');
        writeFileSync(join(folder, 'only-copy.txt'), 'x');
        rmSync(join(folder, '.git'));
        const run = (discard: boolean) =>
            cleanWorktree({
                repo: root,
                name: 't19',
                discard,
                listProcesses: noProcesses,
                git: (args: string[]) => git(root, ...args),
            });
        // Left by a worktree that had the same name before.
        mkdirSync(join(root, '.git', 'worktree-clean'));
        writeFileSync(
            join(root, '.git', 'worktree-clean', 't19'),
            'other-branch\n',
        );
        await assert.rejects(run(false), /\.git.*only-copy\.txt/su);
        assert.ok(existsSync(join(folder, 'only-copy.txt')));

        await run(true);
        assert.equal(existsSync(folder), false);
        assert.doesNotMatch(git(root, 'worktree', 'list'), /\[9\/19-t19\]/u);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('keeps a worktree with uncommitted work and names the files, unless told to discard', async () => {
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
        await assert.rejects(run(false), /uncommitted.*loose\.txt/su);
        assert.ok(existsSync(join(folder, 'loose.txt')));
        assert.deepEqual(killed, []);

        await run(true);
        assert.equal(existsSync(folder), false);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('rethrows a removal failure other than "Invalid argument" and keeps the folder', async () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't4', '9/04-t4');
        await assert.rejects(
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

test('rejects a name that is not a plain folder name', async () => {
    await assert.rejects(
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

function failure(code: string) {
    return Object.assign(new Error(`${code}, Permission denied`), { code });
}

/** Git as it behaves on Windows: it drops the worktree but not its folder. */
function gitThatLeavesTheFolder(root: string, folder: string) {
    return (args: string[]) => {
        if (args[0] !== 'worktree' || args[1] !== 'remove')
            return git(root, ...args);
        rmSync(join(folder, '.git'));
        git(root, 'worktree', 'prune');
        throw new Error(
            `error: failed to delete '${folder}': Permission denied`,
        );
    };
}

test('retries a folder removal that fails with EPERM or EBUSY, then deletes the merged branch', async () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't5', '9/05-t5');
        const failures = ['EPERM', 'EBUSY', 'EPERM', 'EPERM', 'EPERM', 'EPERM'];
        const waits: number[] = [];
        const report = await cleanWorktree({
            repo: root,
            name: 't5',
            listProcesses: noProcesses,
            git: gitThatLeavesTheFolder(root, folder),
            removeFolder: (path: string) => {
                const code = failures.shift();
                if (code) throw failure(code);
                rmSync(path, { recursive: true });
            },
            wait: async (ms: number) => {
                waits.push(ms);
            },
        });
        assert.equal(waits.length, 6);
        assert.equal(existsSync(folder), false);
        assert.equal(report.branchDeleted, true);
        assert.equal(git(root, 'branch', '--list', '9/05-t5').trim(), '');
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a hold that lasts names the processes found and the likely causes, and a rerun finishes the job', async () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't6', '9/06-t6');
        const run = (options: object) =>
            cleanWorktree({
                repo: root,
                name: 't6',
                listProcesses: () => [
                    { pid: 4244, commandLine: `node ${folder}/server.js` },
                ],
                kill: () => {
                    throw new Error('access denied');
                },
                wait: async () => {},
                git: (args: string[]) => git(root, ...args),
                ...options,
            });
        let waited = 0;
        await assert.rejects(
            run({
                git: gitThatLeavesTheFolder(root, folder),
                removeFolder: () => {
                    throw failure('EPERM');
                },
                wait: async (ms: number) => {
                    waited += ms;
                },
            }),
            (error: Error) => {
                assert.match(error.message, /EPERM/u);
                assert.match(error.message, /4244.*server\.js/u);
                assert.match(error.message, /relative paths/u);
                assert.match(error.message, /shell whose working folder/u);
                return true;
            },
        );
        // Longer than the five tries of 4.5 seconds in all that it replaced.
        assert.ok(waited > 10_000, `waited ${waited} ms`);
        assert.ok(existsSync(folder));
        assert.doesNotMatch(git(root, 'worktree', 'list'), /\[9\/06-t6\]/u);
        assert.notEqual(git(root, 'branch', '--list', '9/06-t6').trim(), '');

        const report = await run({});
        assert.equal(existsSync(folder), false);
        assert.equal(report.branch, '9/06-t6');
        assert.equal(report.branchDeleted, true);
        assert.equal(git(root, 'branch', '--list', '9/06-t6').trim(), '');
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a rerun keeps the branch when it gained unmerged work or is checked out elsewhere', async () => {
    const root = setup();
    try {
        for (const [name, elsewhere] of [
            ['t7', false],
            ['t8', true],
        ] as const) {
            const branch = `9/${name}`;
            const folder = addWorktree(root, name, branch);
            const options = {
                repo: root,
                name,
                listProcesses: noProcesses,
                wait: async () => {},
            };
            await assert.rejects(
                cleanWorktree({
                    ...options,
                    git: gitThatLeavesTheFolder(root, folder),
                    removeFolder: () => {
                        throw failure('EBUSY');
                    },
                }),
                /EBUSY/u,
            );
            const other = join(root, '.claude', 'worktrees', `${name}-again`);
            git(root, 'worktree', 'add', '-q', other, branch);
            if (!elsewhere) {
                git(other, 'commit', '-q', '--allow-empty', '-m', 'more');
                git(root, 'worktree', 'remove', other);
            }
            const report = await cleanWorktree({
                ...options,
                git: (args: string[]) => git(root, ...args),
            });
            assert.equal(existsSync(folder), false);
            assert.equal(report.branchDeleted, false);
            assert.notEqual(git(root, 'branch', '--list', branch).trim(), '');
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a removal error that is not a hold on the folder is not retried', async () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't9', '9/09-t9');
        await assert.rejects(
            cleanWorktree({
                repo: root,
                name: 't9',
                listProcesses: noProcesses,
                git: gitThatLeavesTheFolder(root, folder),
                removeFolder: () => {
                    throw failure('EIO');
                },
                wait: async () => assert.fail('waited'),
            }),
            /EIO/u,
        );
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test(
    'stops the demo recorded in the worktree before removing it',
    { timeout: 60_000 },
    async () => {
        const root = setup();
        // Like the real demo's, its command line names no folder.
        const scripts = join(root, 'scripts');
        mkdirSync(scripts);
        writeFileSync(
            join(scripts, 'demo-mode.mjs'),
            `console.log('started'); setInterval(() => {}, 1000);`,
        );
        const demo = spawn(process.execPath, ['scripts/demo-mode.mjs'], {
            cwd: root,
            stdio: ['ignore', 'pipe', 'inherit'],
            windowsHide: true,
        });
        const exited = once(demo, 'exit');
        try {
            const folder = addWorktree(root, 't10', '9/10-t10');
            await once(demo.stdout, 'data');
            recordDemo(root, folder, demo.pid ?? 0);
            await cleanWorktree({
                repo: root,
                name: 't10',
                git: (args: string[]) => git(root, ...args),
            });
            assert.equal(pidAlive(demo.pid ?? 0), false);
            assert.equal(existsSync(folder), false);
        } finally {
            demo.kill();
            await exited;
            rmSync(root, { recursive: true, force: true });
        }
    },
);

function recordDemo(root: string, folder: string, pid: number) {
    writeFileSync(join(root, '.git', 'info', 'exclude'), '.scratch\n');
    mkdirSync(join(folder, '.scratch'));
    writeFileSync(
        join(folder, '.scratch', 'demo.json'),
        JSON.stringify({ status: 'ready', pid, url: 'http://127.0.0.1:1/' }),
    );
}

test('a demo that cannot be stopped keeps the worktree and its record', async () => {
    const root = setup();
    try {
        const folder = addWorktree(root, 't11', '9/11-t11');
        recordDemo(root, folder, 4245);
        await assert.rejects(
            cleanWorktree({
                repo: root,
                name: 't11',
                listProcesses: noProcesses,
                stopDemo: async () => false,
                git: (args: string[]) => git(root, ...args),
            }),
            /demo/u,
        );
        assert.ok(existsSync(join(folder, '.scratch', 'demo.json')));
        assert.match(git(root, 'worktree', 'list'), /t11/u);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a folder Git does not list is kept and its contents named, unless told to discard', async () => {
    const root = setup();
    try {
        const folder = join(root, '.claude', 'worktrees', 't12');
        mkdirSync(join(folder, 'notes'), { recursive: true });
        writeFileSync(join(folder, 'only-copy.txt'), 'x');
        const killed: number[] = [];
        const run = (discard: boolean) =>
            cleanWorktree({
                repo: root,
                name: 't12',
                discard,
                listProcesses: () => [
                    { pid: 4246, commandLine: `node ${folder}/server.js` },
                ],
                kill: (pid: number) => killed.push(pid),
                git: (args: string[]) => git(root, ...args),
            });
        await assert.rejects(run(false), (error: Error) => {
            assert.match(error.message, /--discard/u);
            assert.match(error.message, /notes\//u);
            assert.match(error.message, /only-copy\.txt/u);
            return true;
        });
        assert.ok(existsSync(join(folder, 'only-copy.txt')));
        assert.deepEqual(killed, []);

        await run(true);
        assert.equal(existsSync(folder), false);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a rerun also finishes a worktree that had no branch', async () => {
    const root = setup();
    try {
        const folder = join(root, '.claude', 'worktrees', 't13');
        git(root, 'worktree', 'add', '-q', '--detach', folder, 'main');
        const options = {
            repo: root,
            name: 't13',
            listProcesses: noProcesses,
            wait: async () => {},
        };
        await assert.rejects(
            cleanWorktree({
                ...options,
                git: gitThatLeavesTheFolder(root, folder),
                removeFolder: () => {
                    throw failure('EBUSY');
                },
            }),
            /EBUSY/u,
        );
        const report = await cleanWorktree({
            ...options,
            git: (args: string[]) => git(root, ...args),
        });
        assert.equal(existsSync(folder), false);
        assert.equal(report.branch, undefined);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

/** Cleans `name`, and asserts that nothing is stopped or changed. */
async function assertKeptWithoutCommits(
    root: string,
    name: string,
    branch: string,
) {
    const state = () =>
        git(root, 'for-each-ref') +
        git(root, 'worktree', 'list', '--porcelain');
    const folder = join(root, '.claude', 'worktrees', name);
    const before = state();
    await assert.rejects(
        cleanWorktree({
            repo: root,
            name,
            listProcesses: () => [
                { pid: 4249, commandLine: `node ${folder}/server.js` },
            ],
            kill: () => assert.fail('stopped a process'),
            stopDemo: async () => assert.fail('stopped the demo'),
            git: (args: string[]) => git(root, ...args),
        }),
        (error: Error) => {
            assert.match(error.message, /no commit/u);
            assert.ok(error.message.includes(folder));
            assert.ok(error.message.includes(branch));
            assert.match(error.message, /--discard/u);
            return true;
        },
    );
    assert.equal(state(), before);
    assert.ok(existsSync(join(folder, 'a.txt')));
}

test('keeps a worktree whose branch never had a commit, unless told to discard', async () => {
    const root = setup();
    try {
        const folder = addFreshWorktree(root, 't20', '9/20-t20');
        recordDemo(root, folder, 4250);
        await assertKeptWithoutCommits(root, 't20', '9/20-t20');

        const report = await cleanWorktree({
            repo: root,
            name: 't20',
            discard: true,
            listProcesses: noProcesses,
            stopDemo: async () => true,
            git: (args: string[]) => git(root, ...args),
        });
        assert.equal(existsSync(folder), false);
        assert.equal(report.branchDeleted, true);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a branch that only followed another branch still has no commits', async () => {
    const root = setup();
    try {
        for (const [name, follow] of [
            ['t21', ['merge', '-q', 'main']],
            ['t22', ['rebase', '-q', 'main']],
            ['t23', ['reset', '-q', '--hard', 'main']],
        ] as const) {
            const folder = addFreshWorktree(root, name, `9/old-${name}`);
            git(folder, 'branch', '-m', `9/${name}`);
            git(root, 'commit', '-q', '--allow-empty', '-m', 'merge x: y');
            git(folder, ...follow);
            await assertKeptWithoutCommits(root, name, `9/${name}`);
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a branch name used before, or a log that has expired, does not pass for commits', async () => {
    const root = setup();
    try {
        const reused = addWorktree(root, 't25', '9/25-t25');
        git(root, 'commit', '-q', '--allow-empty', '-m', 'other');
        git(reused, 'checkout', '-q', '-B', '9/25-t25', 'main');
        await assertKeptWithoutCommits(root, 't25', '9/25-t25');

        addFreshWorktree(root, 't26', '9/26-t26');
        git(root, 'reflog', 'expire', '--expire=all', 'refs/heads/9/26-t26');
        await assertKeptWithoutCommits(root, 't26', '9/26-t26');
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('cleans a branch whose commits landed after a rebase, or whose creation has left the log', async () => {
    const root = setup();
    try {
        for (const name of ['t27', 't28']) {
            const branch = `9/${name}`;
            const folder = addFreshWorktree(root, name, branch);
            git(root, 'commit', '-q', '--allow-empty', '-m', 'other');
            writeFileSync(join(folder, `${name}.txt`), 'x');
            git(folder, 'add', '.');
            git(folder, 'commit', '-qm', 'work');
            git(folder, 'rebase', '-q', 'main');
            git(root, 'merge', '-q', '--ff-only', branch);
            if (name === 't28')
                git(root, 'reflog', 'delete', `refs/heads/${branch}@{2}`);
            const report = await cleanWorktree({
                repo: root,
                name,
                listProcesses: noProcesses,
                git: (args: string[]) => git(root, ...args),
            });
            assert.equal(existsSync(folder), false);
            assert.equal(report.branchDeleted, true);
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('cleans a merged integration branch that only got its commits by fast-forward', async () => {
    const root = setup();
    try {
        for (const [name, checkedOut] of [
            ['30', true],
            ['31', false],
        ] as const) {
            const branch = `integration/${name}-x`;
            const folder = addFreshWorktree(root, name, branch);
            // Following main brings no work of the epic.
            git(root, 'commit', '-q', '--allow-empty', '-m', 'other');
            git(folder, 'merge', '-q', '--ff-only', 'main');
            await assertKeptWithoutCommits(root, name, branch);

            const ticket = addFreshWorktree(root, `${name}-01`, `9/${name}`);
            git(ticket, 'commit', '-q', '--allow-empty', '-m', 'work');
            if (checkedOut) {
                git(folder, 'merge', '-q', '--ff-only', `refs/heads/9/${name}`);
            } else {
                git(folder, 'checkout', '-q', '--detach');
                git(root, 'fetch', '-q', '.', `9/${name}:${branch}`);
                git(folder, 'checkout', '-q', branch);
            }
            git(root, 'merge', '-q', '--ff-only', branch);
            const report = await cleanWorktree({
                repo: root,
                name,
                listProcesses: noProcesses,
                git: (args: string[]) => git(root, ...args),
            });
            assert.equal(existsSync(folder), false);
            assert.equal(report.branchDeleted, true);
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('a rerun finishes a discarded worktree without commits, but not a new one with its name and branch', async () => {
    const root = setup();
    try {
        const branch = '9/32-t32';
        const folder = addFreshWorktree(root, 't32', branch);
        await stopHalfway(root, 't32', true, () =>
            rmSync(join(folder, 'a.txt')),
        );
        const options = {
            repo: root,
            name: 't32',
            listProcesses: noProcesses,
            git: (args: string[]) => git(root, ...args),
        };
        const report = await cleanWorktree(options);
        assert.equal(existsSync(folder), false);
        assert.equal(report.branchDeleted, true);

        // Left by a cleanup that was finished by hand.
        const note = join(root, '.git', 'worktree-clean', 't32');
        writeFileSync(note, `${branch}\n`);
        utimesSync(note, new Date(), new Date(Date.now() - 60_000));
        addFreshWorktree(root, 't32', branch);
        await assertKeptWithoutCommits(root, 't32', branch);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
