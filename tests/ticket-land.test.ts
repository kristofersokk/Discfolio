import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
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
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = new URL('../scripts/ticket-land.mjs', import.meta.url);
const { landTicket } = (await import(
    script.href
)) as typeof import('../scripts/ticket-land.mjs');

function git(cwd: string, ...args: string[]) {
    return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
    });
}

/**
 * A repository with two integration branches and the finished ticket 36/01 in
 * the worktree `36-01`, one commit ahead of `integration/36-x`.
 */
function setup(t: TestContext) {
    const root = realpathSync.native(
        mkdtempSync(join(tmpdir(), 'ticket-land-')),
    );
    t.after(() => rmSync(root, { recursive: true, force: true }));
    git(root, 'init', '-q', '-b', 'main');
    git(root, 'config', 'user.email', 't@example.com');
    git(root, 'config', 'user.name', 't');
    writeFileSync(join(root, '.gitignore'), '.claude\n');
    writeFileSync(join(root, 'a.txt'), 'a');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'init');
    git(root, 'branch', 'integration/36-x');
    git(root, 'branch', 'integration/3-y');
    const worktrees = join(root, '.claude', 'worktrees');
    mkdirSync(worktrees, { recursive: true });
    const folder = join(worktrees, '36-01');
    git(
        root,
        'worktree',
        'add',
        '-q',
        '-b',
        'ticket/36-01',
        folder,
        'integration/36-x',
    );
    writeFileSync(join(folder, 'work.txt'), 'work');
    git(folder, 'add', '.');
    git(folder, 'commit', '-qm', 'work');
    return {
        root,
        worktrees,
        folder,
        work: tip(root, 'ticket/36-01'),
        land: (options: object = {}) =>
            landTicket({
                repo: root,
                name: '36-01',
                listProcesses: () => [],
                git: (args: string[]) => git(root, ...args),
                ...options,
            }),
    };
}

const tip = (root: string, branch: string) =>
    git(root, 'rev-parse', `refs/heads/${branch}`).trim();

/** Every branch with its commit, and every worktree. */
const stateOf = (root: string) =>
    git(root, 'for-each-ref') + git(root, 'worktree', 'list', '--porcelain');

/** Asserts that landing is refused with `message` and changes nothing. */
async function assertRefused(
    root: string,
    land: () => Promise<unknown>,
    message: RegExp,
) {
    const before = stateOf(root);
    await assert.rejects(land(), message);
    assert.equal(stateOf(root), before);
}

test('fast-forwards an integration branch that no worktree has checked out, and cleans the worktree', async (t) => {
    const { root, folder, work, land } = setup(t);
    await land();
    assert.equal(tip(root, 'integration/36-x'), work);
    assert.notEqual(tip(root, 'integration/3-y'), work);
    assert.equal(existsSync(folder), false);
    assert.equal(git(root, 'branch', '--list', 'ticket/36-01'), '');
});

test('fast-forwards an integration branch that a worktree has checked out, files included', async (t) => {
    const { root, worktrees, work, land } = setup(t);
    const integration = join(worktrees, '36');
    git(root, 'worktree', 'add', '-q', integration, 'integration/36-x');
    await land();
    assert.equal(tip(root, 'integration/36-x'), work);
    assert.ok(existsSync(join(integration, 'work.txt')));
    assert.equal(git(integration, 'status', '--porcelain'), '');
});

test('changes nothing when the checked-out integration branch has files in the way', async (t) => {
    const { root, worktrees, land } = setup(t);
    const integration = join(worktrees, '36');
    git(root, 'worktree', 'add', '-q', integration, 'integration/36-x');
    writeFileSync(join(integration, 'work.txt'), 'other');
    await assertRefused(root, land, /work\.txt/u);
});

test('refuses when the integration branch is unclear, and takes it as an option', async (t) => {
    const { root, work, land } = setup(t);
    git(root, 'branch', 'integration/36-z');
    await assertRefused(
        root,
        land,
        /integration\/36-x.*integration\/36-z.*--into/su,
    );
    await assertRefused(
        root,
        () => land({ into: 'integration/36-none' }),
        /integration\/36-none/u,
    );
    await assertRefused(root, () => land({ into: 'main' }), /integration\//u);
    await land({ into: 'integration/36-z' });
    assert.equal(tip(root, 'integration/36-z'), work);
    assert.notEqual(tip(root, 'integration/36-x'), work);
});

test('refuses when no integration branch has the number of the ticket, or its branch has none', async (t) => {
    const { root, folder, land } = setup(t);
    git(folder, 'branch', '-m', 'ticket/37-01');
    await assertRefused(root, land, /no integration\/37-.*--into/su);
    git(folder, 'branch', '-m', 'fix-36');
    await assertRefused(root, land, /fix-36.*--into/su);
});

test('changes nothing when the integration branch has moved on, and says to merge it', async (t) => {
    const { root, worktrees, land } = setup(t);
    const integration = join(worktrees, '36');
    git(root, 'worktree', 'add', '-q', integration, 'integration/36-x');
    git(integration, 'commit', '-q', '--allow-empty', '-m', 'other');
    await assertRefused(
        root,
        land,
        /merge integration\/36-x into ticket\/36-01/iu,
    );
});

test('changes nothing when the worktree has uncommitted files, and names them', async (t) => {
    const { root, folder, land } = setup(t);
    writeFileSync(join(folder, 'loose.txt'), 'x');
    await assertRefused(root, land, /commit.*loose\.txt/isu);
});

test('refuses a worktree that is not listed, has no .git file or has no branch', async (t) => {
    const { root, folder, land } = setup(t);
    await assertRefused(root, () => land({ name: '36-09' }), /36-09/u);
    git(folder, 'checkout', '-q', '--detach');
    await assertRefused(root, land, /no branch/u);
    git(folder, 'checkout', '-q', 'ticket/36-01');
    rmSync(join(folder, '.git'));
    await assertRefused(root, land, /\.git file/u);
});

test('refuses to land an integration branch', async (t) => {
    const { root, worktrees, land } = setup(t);
    git(
        root,
        'worktree',
        'add',
        '-q',
        join(worktrees, '36'),
        'integration/36-x',
    );
    await assertRefused(
        root,
        () => land({ name: '36', into: 'integration/3-y' }),
        /integration\/36-x is not a ticket/u,
    );
});

test('creates the next worktree and branch at the new tip', async (t) => {
    const { worktrees, work, land } = setup(t);
    await land({ next: { name: '36-02', branch: 'ticket/36-02' } });
    const next = join(worktrees, '36-02');
    assert.equal(git(next, 'rev-parse', 'HEAD').trim(), work);
    assert.equal(git(next, 'branch', '--show-current').trim(), 'ticket/36-02');
});

test('refuses a worktree whose branch has no commits yet, and says how to discard it', async (t) => {
    const { root, worktrees, folder, land } = setup(t);
    await land({ next: { name: '36-02', branch: 'ticket/36-02' } });
    assert.equal(existsSync(folder), false);
    const next = join(worktrees, '36-02');
    // An agent that has started, but not committed.
    writeFileSync(join(next, 'loose.txt'), 'x');
    const refused = () =>
        assertRefused(
            root,
            () =>
                land({
                    name: '36-02',
                    next: { name: '36-03', branch: 'ticket/36-03' },
                    listProcesses: () => assert.fail('looked for processes'),
                }),
            /36-02.*ticket\/36-02.*no commit.*worktree:clean -- 36-02 --discard/su,
        );
    await refused();
    rmSync(join(next, 'loose.txt'));
    await refused();
    assert.ok(existsSync(next));
});

test('refuses commits that the log of the branch does not show as its own, and says how to land them', async (t) => {
    const { root, worktrees, work, land } = setup(t);
    const next = { name: '36-03', branch: 'ticket/36-03' };
    const refused = (name: string) =>
        assertRefused(
            root,
            () => land({ name, next }),
            new RegExp(
                `ticket/${name}.*no commit.*fetch \\. refs/heads/ticket/${name}:refs/heads/integration/36-x.*worktree:clean -- ${name} --discard.*worktree add -b ticket/36-03`,
                'su',
            ),
        );
    // Created from a branch that already held the commits.
    const folder = join(worktrees, '36-02');
    git(
        root,
        'worktree',
        'add',
        '-q',
        '-b',
        'ticket/36-02',
        folder,
        'ticket/36-01',
    );
    await refused('36-02');
    assert.ok(existsSync(folder));
    // A log that has expired.
    git(root, 'reflog', 'expire', '--expire=all', 'refs/heads/ticket/36-01');
    await refused('36-01');
    // Git does not fetch into a branch that is checked out.
    const integration = join(worktrees, '36');
    git(root, 'worktree', 'add', '-q', integration, 'integration/36-x');
    await assertRefused(
        root,
        land,
        /git -C ".*36" merge --ff-only refs\/heads\/ticket\/36-01/u,
    );
    assert.notEqual(tip(root, 'integration/36-x'), work);
});

test('changes nothing when the next worktree cannot be created', async (t) => {
    const { root, worktrees, land } = setup(t);
    mkdirSync(join(worktrees, 'taken'));
    for (const [name, branch, message] of [
        ['taken', 'ticket/36-02', /taken.*exists/su],
        ['36-02', 'integration/3-y', /integration\/3-y.*exists/su],
        ['36-02', 'not a branch', /not a branch/u],
        ['../36-02', 'ticket/36-02', /worktree name/u],
    ] as const)
        await assertRefused(
            root,
            () => land({ next: { name, branch } }),
            message,
        );
});

test('a cleanup that fails stops before the next worktree and says how to finish', async (t) => {
    const { root, worktrees, folder, work, land } = setup(t);
    git(root, 'worktree', 'lock', folder);
    const next = { name: '36-02', branch: 'ticket/36-02' };
    await assert.rejects(land({ next }), (error: Error) => {
        assert.match(error.message, /locked/u);
        assert.match(error.message, /integration\/36-x now contains/u);
        assert.match(error.message, /ticket:land.*36-01.*again/su);
        return true;
    });
    assert.equal(tip(root, 'integration/36-x'), work);
    assert.equal(existsSync(join(worktrees, '36-02')), false);

    // The integration branch may have moved on since.
    git(root, 'worktree', 'unlock', folder);
    const integration = join(worktrees, '36');
    git(root, 'worktree', 'add', '-q', integration, 'integration/36-x');
    git(integration, 'commit', '-q', '--allow-empty', '-m', 'more');
    await land({ next });
    assert.equal(existsSync(folder), false);
    assert.equal(tip(root, 'ticket/36-02'), tip(root, 'integration/36-x'));
});

test('a cleanup that left only the folder names the commands that finish it', async (t) => {
    const { root, folder, land } = setup(t);
    await assert.rejects(
        land({
            next: { name: '36-02', branch: 'ticket/36-02' },
            wait: async () => {},
            removeFolder: () => {
                throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
            },
            git: (args: string[]) => {
                if (args[0] !== 'worktree' || args[1] !== 'remove')
                    return git(root, ...args);
                rmSync(join(folder, '.git'));
                git(root, 'worktree', 'prune');
                throw new Error('error: failed to delete');
            },
        }),
        /npm run worktree:clean -- 36-01.*git worktree add -b ticket\/36-02 .*36-02.* integration\/36-x/su,
    );
});

test('the command lands from the main folder, and refuses arguments it does not know', (t) => {
    const { root, worktrees, folder, work } = setup(t);
    const run = (...args: string[]) =>
        spawnSync(process.execPath, [fileURLToPath(script), ...args], {
            cwd: root,
            encoding: 'utf8',
            windowsHide: true,
        });
    const before = stateOf(root);
    for (const args of [
        [],
        ['36-01', '36-02', 'ticket/36-02'],
        ['36-01', '--next', '36-02'],
        ['36-01', '--next', '--into', 'integration/36-x'],
        ['36-01', '--into'],
        ['36-01', '--discard'],
    ]) {
        const { status, stderr } = run(...args);
        assert.equal(status, 2, args.join(' '));
        assert.match(stderr, /Usage/u);
    }
    const failed = run('36-09');
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /36-09/u);
    assert.equal(stateOf(root), before);

    const landed = run('36-01', '--next', '36-02', 'ticket/36-02');
    assert.equal(landed.status, 0, landed.stderr);
    assert.equal(existsSync(folder), false);
    assert.equal(
        git(join(worktrees, '36-02'), 'rev-parse', 'HEAD').trim(),
        work,
    );
});
