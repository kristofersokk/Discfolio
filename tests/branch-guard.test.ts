import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { checkCommand, driftReason, isMainFolder, placeReason, projectFolder } =
    (await import(
        new URL('../scripts/branch-guard.mjs', import.meta.url).href
    )) as typeof import('../scripts/branch-guard.mjs');

// Fake layout: only /repo is a main folder.
const mainOnly = (dir: string) =>
    dir.replace(/^[a-z]:/i, '').replace(/\\/g, '/') === '/repo';
const check = (command: string, cwd = '/repo') =>
    checkCommand(command, cwd, mainOnly);

test('blocks switching branches in the main folder, pointing at the worktree rule', () => {
    for (const command of [
        'git checkout main',
        'git checkout -b feature/x',
        'git checkout -B x origin/x',
        'git switch main',
        'git switch -c x',
        'git -c core.x=1 checkout dev',
        'npm run lint && git checkout other',
        'git -C /repo checkout x',
        'cd /repo && git switch y',
        '{ cd /repo; (git switch y); } | tail',
    ]) {
        const result = check(command, '/elsewhere');
        const direct = check(command);
        assert.ok(direct.blocked || result.blocked, `should block: ${command}`);
    }
    const result = check('git checkout main');
    assert.equal(result.blocked, true);
    assert.match(result.reason ?? '', /worktree/);
    assert.match(result.reason ?? '', /conventions\/always\.md/);
});

test('allows the same commands in a worktree', () => {
    assert.equal(
        check('git checkout -b x', '/repo/.claude/worktrees/a').blocked,
        false,
    );
    assert.equal(check('git switch main', '/wt').blocked, false);
    assert.equal(check('cd /wt && git checkout main').blocked, false);
    assert.equal(check('git -C /wt checkout main').blocked, false);
});

test('follows cd and -C into the main folder from elsewhere', () => {
    assert.equal(check('cd /repo && git checkout main', '/wt').blocked, true);
    assert.equal(check('git -C /repo switch x', '/wt').blocked, true);
    assert.equal(check('git -C "/repo" checkout x', '/wt').blocked, true);
});

test('keeps the folder of a line that ends in a subshell for the next lines', () => {
    for (const command of [
        'cd /wt && ( ls )\nnpm run demo &\nsleep 1\ngit checkout -b x',
        'cd /wt && (npx x)\n(npx y) &\ngit checkout -b x',
    ])
        assert.equal(check(command).blocked, false, command);
});

test('allows file checkouts, worktree creation and other commands', () => {
    for (const command of [
        'git checkout -- src/a.ts',
        'git checkout HEAD -- src/a.ts',
        'git worktree add -b ticket/x .claude/worktrees/wt2 integration/y',
        'git status',
        'git log --oneline',
        'git branch --list',
        'echo git checkout main',
        'npm test',
    ]) {
        assert.equal(check(command).blocked, false, command);
    }
});

test('isMainFolder tells a main folder from a worktree in a real repository', () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'branch-guard-')));
    const git = (cwd: string, ...args: string[]) =>
        execFileSync('git', args, { cwd, stdio: 'ignore', windowsHide: true });
    try {
        const main = join(root, 'main');
        const worktree = join(root, 'wt');
        git(root, 'init', '-q', '-b', 'main', main);
        writeFileSync(join(main, 'a.txt'), 'a');
        git(main, 'add', '.');
        git(
            main,
            '-c',
            'user.name=t',
            '-c',
            'user.email=t@t',
            'commit',
            '-qm',
            'a',
        );
        git(main, 'worktree', 'add', '-q', '-b', 'other', worktree);
        assert.equal(isMainFolder(main), true);
        assert.equal(isMainFolder(worktree), false);
        assert.equal(isMainFolder(root), false);
        const gitDir = join(main, '.git').replaceAll('\\', '/');
        assert.equal(
            checkCommand(`GIT_DIR=${gitDir} git switch x`, worktree).blocked,
            true,
        );
        assert.equal(
            checkCommand(`GIT_DIR=${gitDir}/worktrees/wt git switch x`, root)
                .blocked,
            false,
        );
        assert.equal(checkCommand('git checkout other', main).blocked, true);
        for (const restore of ['git checkout a.txt', 'git checkout .'])
            assert.equal(checkCommand(restore, main).blocked, false, restore);
        assert.equal(checkCommand('git checkout b.txt', main).blocked, true);
        assert.equal(
            checkCommand('git checkout main', worktree).blocked,
            false,
        );
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test(
    'reads Git Bash drive paths in cd and -C as Windows drive paths',
    { skip: process.platform !== 'win32' },
    () => {
        assert.equal(check('cd /c/repo && git switch x', '/wt').blocked, true);
        assert.equal(check('git -C /c/repo checkout x', '/wt').blocked, true);
        assert.equal(check('cd /c/wt && git switch x').blocked, false);
    },
);

test('follows PowerShell location changes and separators', () => {
    for (const command of [
        'Set-Location /repo; git checkout main',
        'Set-Location -Path "/repo" && git switch x',
        'set-location -LiteralPath /repo; git switch x',
        'Push-Location /repo; git checkout x',
        'pushd /repo; git switch x',
        'sl /repo; git switch x',
        'cd /repo; git checkout x',
        '& git -C /repo checkout x',
        'git.exe -C /repo switch x',
    ]) {
        assert.equal(check(command, '/wt').blocked, true, command);
    }
    assert.equal(check('Set-Location /wt; git checkout main').blocked, false);
    assert.equal(check('Push-Location -Path /wt; git switch x').blocked, false);
});

test('reads past the values of other PowerShell parameters to the folder', () => {
    for (const parameter of [
        '-ErrorAction Stop',
        '-ea SilentlyContinue',
        '-PassThru -ErrorVariable failed',
        '-ErrorAction:Stop',
    ]) {
        const branch = (folder: string, cwd: string) =>
            checkCommand(
                `Set-Location ${parameter} ${folder}; git checkout -b x`,
                cwd,
                mainOnly,
                () => false,
                'PowerShell',
            ).blocked;
        assert.equal(branch('/wt', '/repo'), false, parameter);
        assert.equal(branch('/repo', '/wt'), true, parameter);
    }
});

test('reads comments, subshells, redirections and PowerShell blocks', () => {
    const guard = (command: string, cwd: string, tool?: string) =>
        checkCommand(command, cwd, mainOnly, () => false, tool).blocked;
    for (const command of [
        "# don't stay\ngit checkout main",
        'git checkout main 2>&1',
        '(cd /repo && git checkout main)',
        'if true; then git switch x; fi',
    ])
        assert.equal(guard(command, '/repo'), true, command);
    for (const command of [
        'ls # x; git checkout main',
        "git commit -F - <<'END-DOC'\ngit checkout main\nEND-DOC",
        '(cd /wt && git checkout main)',
    ])
        assert.equal(guard(command, '/repo'), false, command);
    // A subshell's folder change ends with it.
    assert.equal(guard('(cd /repo && ls); git switch x', '/wt'), false);
    assert.equal(guard('(cd /repo); (git switch x)', '/wt'), false);
    const powerShell = (command: string) => guard(command, '/wt', 'PowerShell');
    // Only Windows reads a backslash as a folder separator.
    const repo = process.platform === 'win32' ? '\\repo' : '/repo';
    assert.equal(
        powerShell(`if ($?) { Set-Location ${repo}; git switch x }`),
        true,
    );
    assert.equal(powerShell('(Set-Location /repo); git switch x'), true);
});

test('allows file restores that can be told apart without --', () => {
    // Fake files: only src/a.ts and docs exist in /repo.
    const isPath = (dir: string, arg: string) =>
        ['src/a.ts', 'docs'].includes(arg) && mainOnly(dir);
    const guard = (command: string) =>
        checkCommand(command, '/repo', mainOnly, isPath);
    for (const command of [
        'git checkout .',
        'git checkout HEAD file.txt',
        'git checkout main src/a.ts docs',
        'git checkout src/a.ts',
        'git checkout -p src/a.ts',
    ]) {
        assert.equal(guard(command).blocked, false, command);
    }
    for (const command of [
        'git checkout main',
        'git checkout -',
        'git checkout -b x',
        'git checkout -b x main',
        'git checkout --orphan x',
        'git checkout --detach HEAD',
        'git checkout -q dev',
    ]) {
        assert.equal(guard(command).blocked, true, command);
    }
    assert.match(guard('git checkout missing.ts').reason ?? '', /--/);
});

test('reads past the prefixes and shells that run a branch switch', () => {
    const guard = (command: string, cwd: string, tool: string) =>
        checkCommand(command, cwd, mainOnly, () => false, tool).blocked;
    for (const [tool, commands] of [
        [
            'Bash',
            [
                'X=1 git switch foo',
                'X=1 Y="a b" git switch foo',
                'list[0]+=1 git switch foo',
                'env X=1 git switch foo',
                'env -u X -i Y=1 git switch foo',
                '/usr/bin/env git checkout -b foo',
                'command git switch foo',
                'exec -a name git switch foo',
                'nice -n 5 git switch foo',
                'nohup git switch foo',
                'stdbuf -o L git switch foo',
                'time git switch foo',
                'timeout -k 5 --foreground 60 git switch foo',
                'env -- git switch foo',
                'X=1 timeout 60 env Y=1 git switch foo',
                '(X=1 git switch foo)',
                'out=$(git switch foo)',
                'bash -c "git switch foo"',
                "sh -lc 'X=1 git switch foo'",
                'eval "git switch foo"',
                '/usr/bin/git switch foo',
            ],
        ],
        [
            'PowerShell',
            [
                'env X=1 git switch foo',
                'command git switch foo',
                'exec git switch foo',
                'nice -n 5 git switch foo',
                'nohup git switch foo',
                'stdbuf -oL git switch foo',
                'time git switch foo',
                'timeout 60 git switch foo',
                '$env:X = "1"; git switch foo',
                '$out = git switch foo',
                '$out=git switch foo',
                '$out += git switch foo',
                'pwsh -NoProfile -Command "git switch foo"',
                'powershell -c git switch foo',
                'cmd /c git switch foo',
                '& "C:\\Program Files\\Git\\cmd\\git.exe" switch foo',
            ],
        ],
    ] as const)
        for (const command of commands) {
            assert.equal(guard(command, '/repo', tool), true, command);
            assert.equal(guard(command, '/wt', tool), false, command);
        }
    for (const command of [
        'X=1 git status',
        'env X=1 git checkout -- a.ts',
        'X="git switch foo" ls',
        'echo env git switch foo',
        'bash scripts/git switch foo',
        'X=1',
    ])
        assert.equal(guard(command, '/repo', 'Bash'), false, command);
});

test('follows folder changes behind prefixes and in nested shells', () => {
    for (const command of [
        'env -C /repo git switch x',
        'env --chdir=/repo X=1 git switch x',
        'bash -c "cd /repo && git switch x"',
        'command cd /repo && git switch x',
        'eval "cd /repo"; git switch x',
    ])
        assert.equal(check(command, '/wt').blocked, true, command);
    for (const command of [
        'env -C /wt git switch x',
        'env --chdir /wt git switch x',
        'bash -c "cd /wt && git switch x"',
    ])
        assert.equal(check(command, '/repo').blocked, false, command);
    // A nested shell's folder change ends with it, and env's with its command.
    assert.equal(
        check('bash -c "cd /repo"; git switch x', '/wt').blocked,
        false,
    );
    assert.equal(check('env -C /repo ls; git switch x', '/wt').blocked, false);
});

test('reads the folder after the /d of a cmd cd', () => {
    const guard = (command: string, cwd: string, tool: string) =>
        checkCommand(command, cwd, mainOnly, () => false, tool).blocked;
    for (const [tool, flag] of [
        ['Bash', '//c'],
        ['PowerShell', '/c'],
    ] as const)
        for (const cd of ['cd /d', 'chdir /D', 'cd']) {
            const into = (folder: string) =>
                `cmd ${flag} "${cd} ${folder} && git switch x"`;
            assert.equal(guard(into('/repo'), '/wt', tool), true, cd);
            assert.equal(guard(into('/wt'), '/repo', tool), false, cd);
            if (process.platform !== 'win32') continue;
            assert.equal(guard(into('C:\\repo'), '/wt', tool), true, cd);
        }
    // In Git Bash, /d on its own is a drive.
    assert.equal(check('cd /d && git switch x').blocked, false);
});

test('reads the options of env, builtin and nested shells', () => {
    for (const command of [
        'env -S "git switch x"',
        'env -S"git switch x"',
        'env --split-string="git switch x"',
        'env -iS "X=1 git switch" x',
        'env -S "-u X git switch x"',
        'env -iu X git switch x',
        'env -uX git switch x',
        'bash -eo pipefail -c "git switch x"',
        'bash --norc -c "git switch x"',
        'pwsh -ExecutionPolicy Bypass -c "git switch x"',
    ]) {
        assert.equal(check(command).blocked, true, command);
        assert.equal(check(command, '/wt').blocked, false, command);
    }
    for (const command of [
        'builtin cd /repo && git switch x',
        'env -iC /repo git switch x',
        'env -S "-C /repo git switch x"',
        'pwsh -WorkingDirectory /repo -c "git switch x"',
        'pwsh -wd /repo -Command "git switch x"',
    ])
        assert.equal(check(command, '/wt').blocked, true, command);
    for (const command of [
        'builtin cd /wt && git switch x',
        'pwsh -WorkingDirectory /wt -c "git switch x"',
        'pwsh -NoProfile -wd /wt -c "git switch x"',
        // A script's own options.
        'bash scripts/a.sh -c "git switch x"',
        'bash -e scripts/a.sh -c "git switch x"',
        'sh -- scripts/a.sh -c "git switch x"',
        'pwsh -File scripts/a.ps1 -c "git switch x"',
    ])
        assert.equal(check(command, '/repo').blocked, false, command);
});

test('follows GIT_DIR into the main folder', () => {
    const guard = (command: string, cwd: string) =>
        checkCommand(
            command,
            cwd,
            (dir) => mainOnly(dir) || mainOnly(dir.replace(/[\\/]\.git$/, '')),
            () => false,
        ).blocked;
    for (const command of [
        'GIT_DIR=/repo/.git git switch x',
        'env GIT_DIR=/repo/.git git switch x',
        'GIT_DIR=.git git -C /repo switch x',
        'GIT_DIR=/repo/.git bash -c "git switch x"',
    ])
        assert.equal(guard(command, '/wt'), true, command);
    for (const command of [
        'GIT_DIR=/repo/.git git status',
        'GIT_DIR=/repo/.git ls; git switch x',
        'GIT_DIR=/repo/.git/worktrees/wt git switch x',
        'GIT_DIR= git switch x',
    ])
        assert.equal(guard(command, '/wt'), false, command);
    // Such a switch would still replace the main folder's files.
    assert.equal(
        guard('GIT_DIR=/repo/.git/worktrees/wt git switch x', '/repo'),
        true,
    );
});

test('takes only a -- followed by a path for a file restore', () => {
    // A file that has the name of a branch on the remote alone.
    const guard = (command: string, cwd = '/repo') =>
        checkCommand(command, cwd, mainOnly, () => true).blocked;
    for (const command of [
        'git checkout main --',
        'git checkout -b x --',
        'git checkout -b x main --',
        'git checkout main -- && npm test',
    ]) {
        assert.equal(guard(command), true, command);
        assert.equal(guard(command, '/wt'), false, command);
    }
    for (const command of [
        'git checkout main -- src/a.ts',
        'git checkout -- src/a.ts docs',
        'git checkout main -- .',
        'git checkout --',
    ])
        assert.equal(guard(command), false, command);
});

test('reads branch options joined with their value or with other options', () => {
    for (const command of [
        'git checkout -bfoo',
        'git checkout -Bfoo origin/foo',
        'git checkout -bfoo origin/foo',
        'git checkout -qb foo main',
    ]) {
        assert.equal(check(command).blocked, true, command);
        assert.equal(check(command, '/wt').blocked, false, command);
    }
    assert.equal(check('git checkout -qf main a.ts').blocked, false);
});

test('allows a branch command that only prints help', () => {
    for (const command of [
        'git switch -h',
        'git switch --help',
        'git checkout -h',
    ])
        assert.equal(check(command).blocked, false, command);
});

test('follows a return to the earlier folder', () => {
    const guard = (command: string, cwd: string, tool: string) =>
        checkCommand(command, cwd, mainOnly, () => false, tool).blocked;
    // From the folder `a`, each ends in `a` again.
    const returns = (b: string) =>
        [
            [
                'Bash',
                [
                    `cd ${b} && cd - && git switch x`,
                    `cd ${b} && npm test; cd - > /dev/null; git switch x`,
                    `cd ${b}; cd -; cd -; cd -; git switch x`,
                    `cd ${b}; (cd - && git switch x)`,
                    `pushd ${b}; popd; git switch x`,
                    `pushd ${b} >/dev/null && ls && popd >/dev/null && git switch x`,
                    `pushd ${b}; pushd /other; popd; popd; git switch x`,
                    `pushd ${b}; cd /other; popd; git switch x`,
                    `pushd ${b}; pushd; git switch x`,
                    `cd ${b}; bash -c "cd -; git switch x"`,
                ],
            ],
            [
                'PowerShell',
                [
                    `Push-Location ${b}; Pop-Location; git switch x`,
                    `Push-Location -Path ${b}; npm test; pop-location; git switch x`,
                    `Push-Location; Set-Location ${b}; Pop-Location; git switch x`,
                    `pushd ${b}; popd; git switch x`,
                    `cd ${b}; cd -; git switch x`,
                    // Each `cd -` goes one step further back.
                    `cd ${b}; cd /other; cd -; cd -; git switch x`,
                ],
            ],
        ] as const;
    for (const [tool, commands] of returns('/wt'))
        for (const command of commands)
            assert.equal(guard(command, '/repo', tool), true, command);
    for (const [tool, commands] of returns('/repo'))
        for (const command of commands)
            assert.equal(guard(command, '/wt', tool), false, command);
    // A subshell's own stack ends with it.
    assert.equal(
        guard('(pushd /repo); popd; git switch x', '/wt', 'Bash'),
        false,
    );
});

test('follows --git-dir into the main folder', () => {
    const guard = (command: string, cwd: string) =>
        checkCommand(
            command,
            cwd,
            (dir) => mainOnly(dir) || mainOnly(dir.replace(/[\\/]\.git$/, '')),
            () => false,
        ).blocked;
    for (const command of [
        'git --git-dir=/repo/.git switch x',
        'git --git-dir /repo/.git switch x',
        'git --git-dir="/repo/.git" --work-tree=/wt checkout main',
        'git --git-dir=.git -C /repo switch x',
        'GIT_DIR=/repo/.git/worktrees/wt git --git-dir=/repo/.git switch x',
    ])
        assert.equal(guard(command, '/wt'), true, command);
    for (const command of [
        'git --git-dir=/repo/.git status',
        'git --git-dir=/repo/.git checkout main -- a.ts',
        'git --git-dir=/repo/.git/worktrees/wt switch x',
        'git --git-dir /repo/.git/worktrees/wt switch x',
    ])
        assert.equal(guard(command, '/wt'), false, command);
});

test('allows the commands that landing a ticket needs in the main folder', () => {
    for (const command of [
        'git -C /wt switch x',
        'git -C /wt checkout -b x --',
        'git worktree add -b ticket/x .claude/worktrees/x integration/y',
        'git fetch . ticket/x:integration/y',
        'git checkout -- src/a.ts',
        'git merge --no-ff integration/y',
        'pushd /wt && git switch x; popd; git merge integration/y',
    ])
        assert.equal(check(command).blocked, false, command);
});

const worktrees = '/repo/.claude/worktrees';
const drifts = (
    command: string,
    {
        cwd = '/repo',
        tool = 'Bash',
        start = '/repo' as string | undefined,
    } = {},
) =>
    checkCommand(command, cwd, mainOnly, () => false, tool, start).reason ===
    driftReason;

test('refuses a command that leaves the shell in a worktree', () => {
    for (const command of [
        'cd .claude/worktrees/23-01 && git status',
        'cd .claude/worktrees/23-01',
        `cd ${worktrees}/23-01/docs; ls | tail -5`,
        'cd .claude/worktrees && cd 23-01',
        'pushd .claude/worktrees/23-01 && ls',
        'cd .claude/worktrees/a && cd ../b && ls',
        '(cd /elsewhere); cd .claude/worktrees/a',
        'eval "cd .claude/worktrees/a"',
        'cd .claude/worktrees/a && (ls)\nsleep 0 &\nwait',
        '{ cd .claude/worktrees/a; ls; }',
        'for w in a b; do cd /repo/.claude/worktrees/$w; done',
    ])
        assert.equal(drifts(command), true, command);
    for (const command of [
        'Set-Location .claude\\worktrees\\23-01; git status'.replaceAll(
            '\\',
            process.platform === 'win32' ? '\\' : '/',
        ),
        `Set-Location -LiteralPath "${worktrees}/23-01"`,
        'Push-Location .claude/worktrees/a; npm test',
        'Set-Location -ErrorAction Stop .claude/worktrees/a',
        'cd .claude/worktrees/a && npm test',
        // PowerShell's parentheses are no subshell.
        '(cd .claude/worktrees/a)',
    ])
        assert.equal(drifts(command, { tool: 'PowerShell' }), true, command);
    assert.equal(
        drifts('cd ../b', { cwd: `${worktrees}/a` }),
        true,
        'from one worktree to another',
    );
    assert.match(driftReason, /git -C <path>/);
    assert.match(driftReason, /\( cd <path> && … \)/);
});

test('allows a command that does not leave the shell in a worktree', () => {
    for (const command of [
        '( cd .claude/worktrees/a && git status )',
        '(cd .claude/worktrees/a && npm test) | tail',
        '{ cd .claude/worktrees/a && npm test; } 2>&1 | tail',
        'for w in a b; do cd .claude/worktrees/$w; ls; cd -; done | head',
        'cd .claude/worktrees/a && npm run demo &',
        'cd .claude/worktrees/a && git status; cd /repo',
        'cd .claude/worktrees/a && git status && cd ../../..',
        'cd .claude/worktrees/a; ls; cd - >/dev/null',
        'pushd .claude/worktrees/a; ls; popd',
        "bash -c 'cd .claude/worktrees/a && ls'",
        'env -C .claude/worktrees/a ls',
        'git -C .claude/worktrees/a status',
        'cd .claude/worktrees && ls',
        'cd docs/epics; ls',
        'echo cd .claude/worktrees/a',
        // Where these go is unclear.
        'cd .claude/worktrees/a; ls; cd "$ROOT"',
        'cd .claude/worktrees/a; ls; cd "$(git rev-parse --show-toplevel)/.."',
        'cd .claude/worktrees/a; ls; cd ~/project',
        'cd .claude/worktrees/a; ls; cd',
        'cd "$WORKTREE" && ls',
    ])
        assert.equal(drifts(command), false, command);
    for (const command of [
        'Push-Location .claude/worktrees/a; npm test; Pop-Location',
        'Set-Location .claude/worktrees/a; ls; Set-Location $root',
        'pwsh -c "cd .claude/worktrees/a; ls"',
    ])
        assert.equal(drifts(command, { tool: 'PowerShell' }), false, command);
});

test('allows a shell that already is in the worktree, and unknown sessions', () => {
    // The EnterWorktree tool puts a session there on purpose.
    const cwd = `${worktrees}/a`;
    for (const command of ['git status', 'cd docs && ls', 'cd /repo'])
        assert.equal(drifts(command, { cwd }), false, command);
    const command = `cd ${worktrees}/b && ls`;
    // A session that was started in a worktree.
    assert.equal(drifts(command, { cwd, start: cwd }), false);
    assert.equal(
        checkCommand(command, '/repo', mainOnly, () => false).blocked,
        false,
    );
});

test(
    'reads drive paths into a worktree on Windows',
    { skip: process.platform !== 'win32' },
    () => {
        const session = { cwd: 'C:\\repo', start: 'c:/repo' };
        for (const command of [
            'cd /c/repo/.claude/worktrees/a && ls',
            'cd "C:\\Repo\\.claude\\worktrees\\a"',
        ])
            assert.equal(drifts(command, session), true, command);
    },
);

/** Whether a worktree is made elsewhere; /repo and its worktrees are the project. */
const misplaces = (command: string, { cwd = '/repo', tool = 'Bash' } = {}) =>
    checkCommand(
        command,
        cwd,
        mainOnly,
        () => false,
        tool,
        '',
        (dir, gitDir) =>
            /^([a-z]:)?\/repo(\/|$)/i.test(
                (gitDir ?? dir).replaceAll('\\', '/'),
            )
                ? '/repo'
                : undefined,
    ).reason === placeReason;

test('refuses a worktree outside .claude/worktrees', () => {
    for (const command of [
        'git worktree add ../Discfolio-48-06',
        'git worktree add -b ticket/x ../wt integration/y',
        'git worktree add ../wt -b .claude/worktrees/x',
        'git worktree add -fb .claude/worktrees/x ../wt',
        'git worktree add --reason .claude/worktrees/x --lock ../wt',
        'git worktree add --detach -- /tmp/wt main',
        'git worktree add wt',
        'git worktree add .claude/wt',
        'git worktree add .claude/worktrees',
        // Nested, where ticket:land and worktree:clean do not look.
        'git worktree add .claude/worktrees/a/b',
        'git worktree add .claude/worktrees/../../../wt',
        'cd .. && git -C /repo worktree add ../wt',
        'cd docs && git worktree add .claude/worktrees/x',
        'git --git-dir=/repo/.git worktree add /elsewhere/wt',
        'X=1 timeout 60 git worktree add ../wt',
        'bash -c "git worktree add ../wt"',
        // It cannot tell where these are.
        'git worktree add "$DIR"',
        'git worktree add ~/wt',
        'git worktree move .claude/worktrees/a ../a',
        'git worktree move -f .claude/worktrees/a ../a',
    ])
        assert.equal(misplaces(command), true, command);
    for (const command of [
        'Set-Location docs; git worktree add ../../wt',
        'git.exe worktree add -b x ../wt main',
        'git worktree add $env:TEMP/wt',
    ])
        assert.equal(misplaces(command, { tool: 'PowerShell' }), true, command);
    assert.equal(
        misplaces('git worktree add .claude/worktrees/b', {
            cwd: '/repo/.claude/worktrees/a',
        }),
        true,
        'inside another worktree',
    );
    assert.match(placeReason, /\.claude\/worktrees\/<name>/);
    assert.match(placeReason, /conventions\/always\.md/);
});

test('allows a worktree in .claude/worktrees, and other repositories', () => {
    for (const command of [
        'git worktree add .claude/worktrees/48-06',
        'git worktree add -b ticket/x .claude/worktrees/x integration/y',
        'git worktree add -bticket/x ./.claude/worktrees/x/',
        'git worktree add --detach /repo/.claude/worktrees/review main',
        'for n in a b; do git worktree add ".claude/worktrees/$n"; done',
        'cd docs && git worktree add ../.claude/worktrees/x',
        'git worktree move .claude/worktrees/a .claude/worktrees/b',
        'git worktree move .claude/worktrees/a .claude/worktrees',
        'git worktree add -h',
        'git worktree list',
        'git worktree prune',
        'git worktree remove ../old',
        'echo git worktree add ../wt',
        'cd /scratch/fixture && git worktree add ../wt',
        'git -C /scratch/fixture worktree add ../wt',
    ])
        assert.equal(misplaces(command), false, command);
    assert.equal(
        misplaces('git worktree add ../b', {
            cwd: '/repo/.claude/worktrees/a',
        }),
        false,
        'beside the worktree it is run in',
    );
    if (process.platform !== 'win32') return;
    assert.equal(
        misplaces('git worktree add .claude\\worktrees\\x', {
            tool: 'PowerShell',
        }),
        false,
    );
});

test('projectFolder gives the main folder of its own repository only', () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'branch-guard-')));
    const git = (cwd: string, ...args: string[]) =>
        execFileSync('git', args, { cwd, stdio: 'ignore', windowsHide: true });
    try {
        const main = join(root, 'main');
        const worktree = join(root, 'wt');
        const other = join(root, 'other');
        for (const folder of [main, other])
            git(root, 'init', '-q', '-b', 'main', folder);
        const user = ['-c', 'user.name=t', '-c', 'user.email=t@t'];
        git(main, ...user, 'commit', '-q', '--allow-empty', '-m', 'a');
        git(main, 'worktree', 'add', '-q', '-b', 'x', worktree);
        for (const own of [main, worktree]) {
            assert.equal(projectFolder(main, undefined, own), main);
            assert.equal(projectFolder(worktree, undefined, own), main);
            assert.equal(projectFolder(root, join(main, '.git'), own), main);
            assert.equal(projectFolder(other, undefined, own), undefined);
            assert.equal(projectFolder(root, undefined, own), undefined);
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
