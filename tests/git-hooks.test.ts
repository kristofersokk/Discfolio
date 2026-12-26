import assert from 'node:assert/strict';
import { execFileSync, execSync, spawnSync } from 'node:child_process';
import {
    chmodSync,
    copyFileSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';

const { setUpGitHooks } = (await import(
    new URL('../scripts/set-up-git-hooks.mjs', import.meta.url).href
)) as typeof import('../scripts/set-up-git-hooks.mjs');

// A temporary folder, and an environment that hides the developer's Git config.
function scratch(t: TestContext) {
    const root = realpathSync.native(
        mkdtempSync(join(tmpdir(), 'discfolio-hooks-')),
    );
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const globalConfig = join(root, 'gitconfig');
    writeFileSync(globalConfig, '');
    const env = {
        ...process.env,
        GIT_CONFIG_GLOBAL: globalConfig,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CEILING_DIRECTORIES: root,
    };
    const git = (cwd: string, ...args: string[]) =>
        execFileSync('git', args, {
            cwd,
            env,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
        }).trim();
    const repository = join(root, 'repository');
    mkdirSync(repository);
    git(repository, 'init', '--quiet');
    return { root, repository, env, git };
}

test('the hooks path is set to the committed folder, relative', (t) => {
    const { repository, env, git } = scratch(t);
    setUpGitHooks(repository, { env });
    assert.equal(
        git(repository, 'config', '--local', 'core.hooksPath'),
        '.githooks',
    );
    assert.equal(setUpGitHooks(repository, { env }), undefined);
});

test('inherited Git variables do not point the set-up elsewhere', (t) => {
    const { root, repository, env, git } = scratch(t);
    const other = join(root, 'other');
    mkdirSync(other);
    git(other, 'init', '--quiet');
    const inherited = {
        ...env,
        GIT_DIR: join(other, '.git'),
        GIT_WORK_TREE: repository,
    };
    assert.equal(setUpGitHooks(repository, { env: inherited }), undefined);
    assert.equal(git(repository, 'config', 'core.hooksPath'), '.githooks');
    assert.throws(() => git(other, 'config', '--local', 'core.hooksPath'));
});

test('a different hooks path is left alone with a message', (t) => {
    const { repository, env, git } = scratch(t);
    git(repository, 'config', 'core.hooksPath', 'my-hooks');
    const message = setUpGitHooks(repository, { env });
    assert.match(message ?? '', /my-hooks/u);
    assert.equal(git(repository, 'config', 'core.hooksPath'), 'my-hooks');
});

test('a folder without its own Git repository is left alone', (t) => {
    const { root, repository, env, git } = scratch(t);
    const loose = join(root, 'loose');
    const nested = join(repository, 'nested');
    mkdirSync(loose);
    mkdirSync(nested);
    assert.equal(setUpGitHooks(loose, { env }), undefined);
    assert.equal(setUpGitHooks(nested, { env }), undefined);
    assert.throws(() => git(repository, 'config', 'core.hooksPath'));
});

test('a missing git program is not an error', (t) => {
    const { repository, env } = scratch(t);
    assert.equal(
        setUpGitHooks(repository, { env, git: 'no-such-git-program' }),
        undefined,
    );
});

const hooks = ['pre-commit', 'pre-merge-commit', 'commit-msg'];

// A repository with the committed hooks and a stand-in quick check, which prints
// the Git variables it sees and fails while a file named `broken` is there.
function withHooks(t: TestContext) {
    const { repository, env, git } = scratch(t);
    mkdirSync(join(repository, '.githooks'));
    for (const name of hooks) {
        const hook = join(repository, '.githooks', name);
        copyFileSync(new URL(`../.githooks/${name}`, import.meta.url), hook);
        chmodSync(hook, 0o755);
    }
    mkdirSync(join(repository, 'scripts'));
    for (const name of ['commit-subject.mjs', 'installed-packages.mjs'])
        copyFileSync(
            new URL(`../scripts/${name}`, import.meta.url),
            join(repository, 'scripts', name),
        );
    const lock = (path: string, version: string) =>
        writeFileSync(
            join(repository, path),
            JSON.stringify({ packages: { 'node_modules/react': { version } } }),
        );
    lock('package-lock.json', '19.3.1');
    writeFileSync(
        join(repository, 'package.json'),
        JSON.stringify({ scripts: { 'check:quick': 'node check.mjs' } }),
    );
    writeFileSync(
        join(repository, 'check.mjs'),
        [
            "import { existsSync } from 'node:fs';",
            "console.log('GIT_INDEX_FILE=' + process.env.GIT_INDEX_FILE);",
            "process.exit(existsSync('broken') ? 1 : 0);",
        ].join('\n'),
    );
    setUpGitHooks(repository, { env });
    git(repository, 'config', 'user.name', 'Test');
    git(repository, 'config', 'user.email', 'test@example.invalid');
    const attempt = (...args: string[]) => {
        const result = spawnSync('git', args, {
            cwd: repository,
            env,
            encoding: 'utf8',
            windowsHide: true,
        });
        return { code: result.status, output: result.stdout + result.stderr };
    };
    const commit = () => {
        git(repository, 'add', 'package.json', 'check.mjs');
        return attempt('commit', '--allow-empty', '-m', 'Try');
    };
    const installed = (version = '19.3.1') => {
        mkdirSync(join(repository, 'node_modules'));
        lock('node_modules/.package-lock.json', version);
    };
    return { repository, env, git, attempt, commit, installed };
}

// The same repository with two branches that merge without conflicts. The check
// passes on each, and fails on the merge, which has both `left` and `right`.
function withBranches(t: TestContext) {
    const context = withHooks(t);
    const { repository, git, attempt } = context;
    writeFileSync(
        join(repository, 'check.mjs'),
        [
            "import { existsSync } from 'node:fs';",
            "console.log('GIT_INDEX_FILE=' + process.env.GIT_INDEX_FILE);",
            "process.exit(existsSync('left') && existsSync('right') ? 1 : 0);",
        ].join('\n'),
    );
    // Set up without the hooks, which the tests then try on the merge alone.
    const commitFile = (name: string) => {
        writeFileSync(join(repository, name), '');
        git(repository, 'add', name);
        git(repository, 'commit', '--quiet', '--no-verify', '-m', name);
    };
    commitFile('start');
    git(repository, 'branch', 'other');
    commitFile('left');
    git(repository, 'switch', '--quiet', 'other');
    commitFile('right');
    git(repository, 'switch', '--quiet', '-');
    const merge = () => attempt('merge', '--no-edit', 'other');
    const parents = () =>
        git(repository, 'log', '-1', '--format=%P').split(' ').length;
    return { ...context, merge, parents };
}

test('a commit without installed dependencies is refused, naming npm ci', (t) => {
    const { commit } = withHooks(t);
    const { code, output } = commit();
    assert.notEqual(code, 0);
    assert.match(output, /npm ci/u);
});

test('a commit with outdated dependencies is refused before the quick check', (t) => {
    const { commit, installed } = withHooks(t);
    installed('19.0.0');
    const { code, output } = commit();
    assert.notEqual(code, 0);
    assert.match(output, /react/u);
    assert.match(output, /npm ci/u);
    assert.doesNotMatch(output, /GIT_INDEX_FILE=/u);
});

test('a commit that fails the quick check is refused with its output', (t) => {
    const { repository, commit, installed } = withHooks(t);
    installed();
    writeFileSync(join(repository, 'broken'), '');
    const { code, output } = commit();
    assert.notEqual(code, 0);
    assert.match(output, /GIT_INDEX_FILE=/u);
});

test('the check runs without the variables Git sets for hooks', (t) => {
    const { commit, installed } = withHooks(t);
    installed();
    const { code, output } = commit();
    assert.equal(code, 0, output);
    assert.match(output, /GIT_INDEX_FILE=undefined/u);
});

test('a merge without installed dependencies is refused, naming npm ci', (t) => {
    const { merge, parents } = withBranches(t);
    const { code, output } = merge();
    assert.notEqual(code, 0);
    assert.match(output, /npm ci/u);
    assert.equal(parents(), 1);
});

test('a merge with outdated dependencies is refused, naming npm ci', (t) => {
    const { installed, merge, parents } = withBranches(t);
    installed('19.0.0');
    const { code, output } = merge();
    assert.notEqual(code, 0);
    assert.match(output, /npm ci/u);
    assert.equal(parents(), 1);
});

test('a merge that fails the quick check is refused, and git commit finishes it once fixed', (t) => {
    const { repository, git, attempt, installed, merge, parents } =
        withBranches(t);
    installed();
    const refused = merge();
    assert.notEqual(refused.code, 0);
    assert.match(refused.output, /GIT_INDEX_FILE=/u);
    assert.equal(parents(), 1);

    assert.notEqual(attempt('commit', '--no-edit').code, 0);
    git(repository, 'rm', '--quiet', '--force', 'right');
    const finished = attempt('commit', '--no-edit');
    assert.equal(finished.code, 0, finished.output);
    assert.equal(parents(), 2);
});

test('a merge that passes is made, its check without the variables Git sets', (t) => {
    const { repository, git, installed, merge, parents } = withBranches(t);
    installed();
    git(repository, 'rm', '--quiet', 'left');
    git(repository, 'commit', '--quiet', '--no-verify', '-m', 'Fix');
    const { code, output } = merge();
    assert.equal(code, 0, output);
    assert.match(output, /GIT_INDEX_FILE=undefined/u);
    assert.equal(parents(), 2);
});

// Writes a file of an epic's folder, and stages it.
function changeEpic(
    { repository, git }: ReturnType<typeof withHooks>,
    epic: string,
    text = '',
) {
    const folder = join(repository, 'docs', 'epics', epic);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'map.md'), text);
    git(repository, 'add', 'docs');
}

test('a commit that changes an epic needs its number in the subject', (t) => {
    const context = withHooks(t);
    const { attempt, installed } = context;
    installed();
    changeEpic(context, '36-ci');
    const refused = attempt('commit', '-m', 'Claim epic 36');
    assert.notEqual(refused.code, 0);
    assert.match(refused.output, /"36: "/u);
    const made = attempt('commit', '-m', '36: Claim epic 36');
    assert.equal(made.code, 0, made.output);
});

test('comment lines above the subject in the editor are not the subject', (t) => {
    const context = withHooks(t);
    const { repository, attempt, installed } = context;
    installed();
    changeEpic(context, '36-ci');
    writeFileSync(join(repository, 'message'), '# Hint\n\n36: Claim\n');
    const made = attempt('commit', '--cleanup=strip', '-F', 'message');
    assert.equal(made.code, 0, made.output);
});

test('only the files of the commit count, not others that are staged', (t) => {
    const context = withHooks(t);
    const { repository, attempt, installed } = context;
    installed();
    changeEpic(context, '36-ci');
    assert.equal(attempt('commit', '-m', '36: Start').code, 0);
    changeEpic(context, '36-ci', 'changed');
    writeFileSync(join(repository, 'notes'), '');
    context.git(repository, 'add', 'notes');
    const made = attempt('commit', '-m', 'Add notes', 'notes');
    assert.equal(made.code, 0, made.output);
    const refused = attempt('commit', '-m', 'Change the map', 'docs');
    assert.notEqual(refused.code, 0);
});

test('a file moved out of an epic folder counts as a change to it', (t) => {
    const context = withHooks(t);
    const { repository, git, attempt, installed } = context;
    installed();
    changeEpic(context, '36-ci', 'text that Git finds again');
    assert.equal(attempt('commit', '-m', '36: Start').code, 0);
    git(repository, 'mv', 'docs/epics/36-ci/map.md', 'map.md');
    assert.notEqual(attempt('commit', '-m', 'Move the map').code, 0);
});

test('an amended commit is checked for what the amendment changes', (t) => {
    const context = withHooks(t);
    const { attempt, installed } = context;
    installed();
    changeEpic(context, '36-ci');
    assert.equal(attempt('commit', '-m', '36: Start').code, 0);
    changeEpic(context, '36-ci', 'changed');
    assert.notEqual(attempt('commit', '--amend', '-m', 'Start').code, 0);
    const amended = attempt('commit', '--amend', '--no-edit');
    assert.equal(amended.code, 0, amended.output);
});

test('a merge commit is not checked, with or without a conflict', (t) => {
    const context = withHooks(t);
    const { repository, git, attempt, installed } = context;
    installed();
    git(repository, 'add', 'package.json', 'check.mjs');
    git(repository, 'commit', '--quiet', '-m', 'Start');
    git(repository, 'branch', 'other');
    changeEpic(context, '36-ci', 'ours');
    git(repository, 'commit', '--quiet', '-m', '36: Ours');
    git(repository, 'switch', '--quiet', 'other');
    changeEpic(context, '27-art');
    git(repository, 'commit', '--quiet', '-m', '27: Theirs');
    git(repository, 'switch', '--quiet', '-');
    const clean = attempt('merge', '--no-edit', 'other');
    assert.equal(clean.code, 0, clean.output);

    git(repository, 'switch', '--quiet', 'other');
    changeEpic(context, '36-ci', 'theirs');
    git(repository, 'commit', '--quiet', '-m', '36: Theirs');
    git(repository, 'switch', '--quiet', '-');
    assert.notEqual(attempt('merge', '--no-edit', 'other').code, 0);
    changeEpic(context, '36-ci', 'both');
    const finished = attempt('commit', '--no-edit');
    assert.equal(finished.code, 0, finished.output);
    assert.equal(
        git(repository, 'log', '-1', '--format=%P').split(' ').length,
        2,
    );
});

// Git skips a hook that is not executable, except on Windows.
test('the committed hooks are executable', () => {
    const listed = execFileSync('git', ['ls-files', '--stage', '.githooks'], {
        cwd: new URL('..', import.meta.url),
        encoding: 'utf8',
        windowsHide: true,
    });
    for (const name of hooks)
        assert.match(
            listed,
            new RegExp(`^100755 .*\\t\\.githooks/${name}$`, 'mu'),
        );
});

function runPrepare(directory: string, env: NodeJS.ProcessEnv) {
    const { scripts } = JSON.parse(
        readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { scripts: { prepare: string } };
    execSync(scripts.prepare, {
        cwd: directory,
        env,
        stdio: 'pipe',
        windowsHide: true,
    });
}

test('prepare succeeds where the scripts folder is not copied', (t) => {
    const { repository, env } = scratch(t);
    assert.doesNotThrow(() => runPrepare(repository, env));
});

test('prepare runs the set-up script where it is there', (t) => {
    const { repository, env, git } = scratch(t);
    mkdirSync(join(repository, 'scripts'));
    copyFileSync(
        new URL('../scripts/set-up-git-hooks.mjs', import.meta.url),
        join(repository, 'scripts', 'set-up-git-hooks.mjs'),
    );
    runPrepare(repository, env);
    assert.equal(git(repository, 'config', 'core.hooksPath'), '.githooks');
});
