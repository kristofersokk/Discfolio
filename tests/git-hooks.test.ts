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

// A repository with the committed hook and a stand-in quick check, which prints
// the Git variables it sees and fails while a file named `broken` is there.
function withHook(t: TestContext) {
    const { repository, env, git } = scratch(t);
    mkdirSync(join(repository, '.githooks'));
    const hook = join(repository, '.githooks', 'pre-commit');
    copyFileSync(new URL('../.githooks/pre-commit', import.meta.url), hook);
    chmodSync(hook, 0o755);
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
    const commit = () => {
        git(repository, 'add', 'package.json', 'check.mjs');
        const result = spawnSync(
            'git',
            ['commit', '--allow-empty', '-m', 'Try'],
            { cwd: repository, env, encoding: 'utf8', windowsHide: true },
        );
        return { code: result.status, output: result.stdout + result.stderr };
    };
    const installed = () => {
        mkdirSync(join(repository, 'node_modules'));
        writeFileSync(
            join(repository, 'node_modules', '.package-lock.json'),
            '{}',
        );
    };
    return { repository, commit, installed };
}

test('a commit without installed dependencies is refused, naming npm ci', (t) => {
    const { commit } = withHook(t);
    const { code, output } = commit();
    assert.notEqual(code, 0);
    assert.match(output, /npm ci/u);
});

test('a commit that fails the quick check is refused with its output', (t) => {
    const { repository, commit, installed } = withHook(t);
    installed();
    writeFileSync(join(repository, 'broken'), '');
    const { code, output } = commit();
    assert.notEqual(code, 0);
    assert.match(output, /GIT_INDEX_FILE=/u);
});

test('the check runs without the variables Git sets for hooks', (t) => {
    const { commit, installed } = withHook(t);
    installed();
    const { code, output } = commit();
    assert.equal(code, 0, output);
    assert.match(output, /GIT_INDEX_FILE=undefined/u);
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
