import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { alertFlagPath, setAlertMode } = (await import(
    new URL('../scripts/attention-signal.mjs', import.meta.url).href
)) as typeof import('../scripts/attention-signal.mjs');

function git(cwd: string, ...args: string[]) {
    execFileSync('git', args, { cwd, stdio: 'ignore', windowsHide: true });
}

test('alert mode set in the main folder is on in a worktree and off after reset', () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'alert-flag-')));
    try {
        const main = join(root, 'main');
        mkdirSync(main);
        git(main, 'init', '-q');
        git(
            main,
            '-c',
            'user.name=t',
            '-c',
            'user.email=t@t',
            'commit',
            '-q',
            '--allow-empty',
            '-m',
            'x',
        );
        const tree = join(root, 'tree');
        git(main, 'worktree', 'add', '-q', '-b', 'b', tree);

        const mainFlag = alertFlagPath(main);
        const treeFlag = alertFlagPath(tree);
        assert.equal(treeFlag, mainFlag);

        setAlertMode(true, mainFlag);
        assert.ok(existsSync(treeFlag));

        setAlertMode(false, treeFlag);
        assert.ok(!existsSync(mainFlag));
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
