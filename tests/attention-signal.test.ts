import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    existsSync,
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
    setAlertMode,
    windowsSignalCommand,
} = (await import(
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

test('each hook run appends a line, with alert mode off or on, and the log is trimmed past twice its size', () => {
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

        const events = () =>
            readFileSync(log, 'utf8')
                .trimEnd()
                .split('\n')
                .map((line) => line.split(' ')[1]);
        for (let i = 0; i < 6; i++) {
            logHookRun(
                log,
                { event: `E${i}`, flagFound: true, reason: 'a\nb' },
                new Date('2026-01-02T03:04:07.000Z'),
                4,
            );
        }
        // 8 lines: not past twice the limit of 4, so nothing is trimmed yet.
        assert.equal(events().length, 8);
        logHookRun(
            log,
            { event: 'E6', flagFound: true, reason: 'a\nb' },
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

test('a SessionStart reset, the on and off commands and the env opt-out each log a line', () => {
    const f = hookFolder();
    try {
        runHook({ command: 'on', raw: '', env: {}, flag: f.flag, log: f.log });
        assert.ok(existsSync(f.flag));
        runHook({
            command: '--reset',
            raw: JSON.stringify({
                hook_event_name: 'SessionStart',
                source: 'clear',
            }),
            env: {},
            flag: f.flag,
            log: f.log,
        });
        assert.ok(!existsSync(f.flag));
        runHook({ command: 'on', raw: '', env: {}, flag: f.flag, log: f.log });
        runHook({ command: 'off', raw: '', env: {}, flag: f.flag, log: f.log });
        const reason = runHook({
            command: undefined,
            raw: JSON.stringify({
                hook_event_name: 'Notification',
                message: 'x',
            }),
            env: { CLAUDE_ATTENTION_SIGNAL: 'off' },
            flag: f.flag,
            log: f.log,
        });
        assert.equal(reason, null);
        assert.deepEqual(f.lines(), [
            'alerts flag=no reason=turned on',
            'SessionStart flag=yes reason=reset source=clear',
            'alerts flag=no reason=turned on',
            'alerts flag=yes reason=turned off',
            'Notification flag=no reason=disabled-by-env',
        ]);
    } finally {
        rmSync(f.root, { recursive: true, force: true });
    }
});

test('bad hook input still logs a line and signals nothing', () => {
    const f = hookFolder();
    try {
        writeFileSync(f.flag, 'x');
        const reason = runHook({
            command: undefined,
            raw: '{not json',
            env: {},
            flag: f.flag,
            log: f.log,
        });
        assert.equal(reason, null);
        assert.deepEqual(f.lines(), ['unknown flag=yes reason=bad-input']);
    } finally {
        rmSync(f.root, { recursive: true, force: true });
    }
});

test('a hook run signals the reason when alert mode is on', () => {
    const f = hookFolder();
    try {
        writeFileSync(f.flag, 'x');
        const reason = runHook({
            command: undefined,
            raw: JSON.stringify({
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
        assert.match(f.lines()[0] ?? '', /^Notification flag=yes reason=/u);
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
