import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    existsSync,
    readFileSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { alertFlagPath, alertLogPath, logHookRun, setAlertMode } = (await import(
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

test('each hook run appends a line, with alert mode off or on, and the log is trimmed', () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'alert-log-')));
    try {
        const log = join(root, 'sub', 'alert-hook.log');
        logHookRun(
            log,
            { event: 'Stop', flagFound: false, reason: null },
            new Date('2026-01-02T03:04:05.000Z'),
        );
        logHookRun(
            log,
            { event: 'Notification', flagFound: true, reason: 'Needs you' },
            new Date('2026-01-02T03:04:06.000Z'),
        );
        assert.deepEqual(readFileSync(log, 'utf8').trimEnd().split('\n'), [
            '2026-01-02T03:04:05.000Z Stop flag=no reason=none',
            '2026-01-02T03:04:06.000Z Notification flag=yes reason=Needs you',
        ]);

        for (let i = 0; i < 5; i++) {
            logHookRun(
                log,
                { event: `E${i}`, flagFound: true, reason: 'a\nb' },
                new Date('2026-01-02T03:04:07.000Z'),
                3,
            );
        }
        const lines = readFileSync(log, 'utf8').trimEnd().split('\n');
        assert.equal(lines.length, 3);
        assert.deepEqual(
            lines.map((line) => line.split(' ')[1]),
            ['E2', 'E3', 'E4'],
        );
        assert.ok(lines[2]?.endsWith('reason=a b'));
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('the log sits beside the shared flag', () => {
    assert.equal(join(alertLogPath(), '..'), join(alertFlagPath(), '..'));
});
