import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    readFileSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const {
    alertFlagPath,
    alertLogPath,
    logHookRun,
    runHook,
    windowsSignalCommand,
} = (await import(
    new URL('../scripts/attention-signal.mjs', import.meta.url).href
)) as typeof import('../scripts/attention-signal.mjs');

function git(cwd: string, ...args: string[]) {
    execFileSync('git', args, { cwd, stdio: 'ignore', windowsHide: true });
}

test('the main folder and its worktrees share one flag file', () => {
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
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('each hook run appends a line, with alert mode off or on, and the log is trimmed past twice its size', () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'alert-log-')));
    try {
        const log = join(root, 'sub', 'alert-hook.log');
        logHookRun(
            log,
            { event: 'Stop', session: 's1', flagFound: false, reason: null },
            new Date('2026-01-02T03:04:05.000Z'),
        );
        logHookRun(
            log,
            {
                event: 'Notification',
                session: 's2',
                flagFound: true,
                reason: 'Needs you',
            },
            new Date('2026-01-02T03:04:06.000Z'),
        );
        assert.deepEqual(readFileSync(log, 'utf8').trimEnd().split('\n'), [
            '2026-01-02T03:04:05.000Z Stop session=s1 flag=no reason=none',
            '2026-01-02T03:04:06.000Z Notification session=s2 flag=yes reason=Needs you',
        ]);

        const events = () =>
            readFileSync(log, 'utf8')
                .trimEnd()
                .split('\n')
                .map((line) => line.split(' ')[1]);
        for (let i = 0; i < 6; i++) {
            logHookRun(
                log,
                {
                    event: `E${i}`,
                    session: 's1',
                    flagFound: true,
                    reason: 'a\nb',
                },
                new Date('2026-01-02T03:04:07.000Z'),
                4,
            );
        }
        // 8 lines: not past twice the limit of 4, so nothing is trimmed yet.
        assert.equal(events().length, 8);
        logHookRun(
            log,
            { event: 'E6', session: 's1', flagFound: true, reason: 'a\nb' },
            new Date('2026-01-02T03:04:07.000Z'),
            4,
        );
        assert.deepEqual(events(), ['E3', 'E4', 'E5', 'E6']);
        assert.ok(readFileSync(log, 'utf8').trimEnd().endsWith('reason=a b'));
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

function hookFolder() {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'alert-run-')));
    return {
        root,
        flag: join(root, 'alert-mode-on'),
        log: join(root, 'alert-hook.log'),
        lines: () =>
            readFileSync(join(root, 'alert-hook.log'), 'utf8')
                .trimEnd()
                .split('\n')
                .map((line) => line.slice(line.indexOf(' ') + 1)),
    };
}

test('the env opt-out signals nothing and logs a line', () => {
    const f = hookFolder();
    try {
        writeFileSync(f.flag, `${new Date().toISOString()} s1\n`);
        const reason = runHook({
            command: undefined,
            raw: JSON.stringify({
                session_id: 's1',
                hook_event_name: 'Notification',
                message: 'x',
            }),
            env: { CLAUDE_ATTENTION_SIGNAL: 'off' },
            flag: f.flag,
            log: f.log,
        });
        assert.equal(reason, null);
        assert.deepEqual(f.lines(), [
            'Notification session=s1 flag=yes reason=disabled-by-env',
        ]);
    } finally {
        rmSync(f.root, { recursive: true, force: true });
    }
});

test('bad hook input still logs a line and signals nothing', () => {
    const f = hookFolder();
    try {
        writeFileSync(f.flag, `${new Date().toISOString()} s1\n`);
        const reason = runHook({
            command: undefined,
            raw: '{not json',
            env: {},
            flag: f.flag,
            log: f.log,
        });
        assert.equal(reason, null);
        assert.deepEqual(f.lines(), [
            'unknown session=unknown flag=no reason=bad-input',
        ]);
    } finally {
        rmSync(f.root, { recursive: true, force: true });
    }
});

test('a hook run signals the reason when alert mode is on', () => {
    const f = hookFolder();
    try {
        writeFileSync(f.flag, `${new Date().toISOString()} s1\n`);
        const reason = runHook({
            command: undefined,
            raw: JSON.stringify({
                session_id: 's1',
                hook_event_name: 'Notification',
                notification_type: 'permission_prompt',
                message: 'Claude needs your permission to use Bash',
            }),
            env: {},
            flag: f.flag,
            log: f.log,
        });
        assert.ok(reason);
        assert.equal(f.lines().length, 1);
        assert.match(
            f.lines()[0] ?? '',
            /^Notification session=s1 flag=yes reason=/u,
        );
    } finally {
        rmSync(f.root, { recursive: true, force: true });
    }
});

test('the log sits beside the shared flag', () => {
    assert.equal(join(alertLogPath(), '..'), join(alertFlagPath(), '..'));
});

test('the Windows signal starts outside the hook through WMI and carries the reason as base64', () => {
    const reason = 'Do you approve "A2"? It\'s 50% done; ünïcode → ok';
    const script = 'C:\\repo dir\\scripts\\attention-signal.ps1';
    const command = windowsSignalCommand(reason, script);

    assert.match(
        command,
        /Invoke-CimMethod -ClassName Win32_Process -MethodName Create/,
    );
    const encoded = /-ReasonBase64 ([A-Za-z0-9+/=]+)/.exec(command)?.[1];
    assert.ok(encoded, 'the command passes -ReasonBase64');
    assert.equal(Buffer.from(encoded, 'base64').toString('utf8'), reason);
    assert.ok(
        command.includes(`-File "${script}"`),
        'the script path is quoted',
    );
    assert.ok(
        !command.includes(reason),
        'the raw reason is not in the command',
    );
});
