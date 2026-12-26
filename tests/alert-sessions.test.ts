import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
    closeSync,
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    openSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const { runHook } = (await import(
    new URL('../scripts/attention-signal.mjs', import.meta.url).href
)) as typeof import('../scripts/attention-signal.mjs');

const start = new Date('2026-01-02T03:04:05.000Z');
const daysLater = (days: number) =>
    new Date(start.getTime() + days * 24 * 60 * 60 * 1000);

/** Hook runs of several chats that share one scratch git folder. */
function chats(t: TestContext) {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'alert-chats-')));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const flag = join(root, 'alert-mode-on');
    const log = join(root, 'alert-hook.log');
    const run = (input: object, command?: string, now = start) =>
        runHook({ command, raw: JSON.stringify(input), env: {}, flag, now });
    return {
        flag,
        log,
        run,
        /** The chat `session` runs a shell command. */
        shell: (session: string, command: string, tool = 'Bash', now = start) =>
            run(
                {
                    session_id: session,
                    hook_event_name: 'PreToolUse',
                    tool_name: tool,
                    tool_input: { command },
                },
                undefined,
                now,
            ),
        /** Whether a permission prompt in the chat `session` signals. */
        signals: (session: string, now = start) =>
            run(
                {
                    session_id: session,
                    hook_event_name: 'Notification',
                    message: 'Claude needs your permission',
                },
                undefined,
                now,
            ) !== null,
    };
}

for (const input of [
    { hook_event_name: 'SessionStart', source: 'startup' },
    { hook_event_name: 'SessionStart', source: 'clear' },
    { hook_event_name: 'SessionEnd', reason: 'other' },
]) {
    const name = `${input.hook_event_name} ${input.source ?? input.reason}`;
    test(`${name} turns alerts off for its own chat and no other`, (t) => {
        const { run, shell, signals } = chats(t);
        shell('one', 'npm run alerts -- on');
        assert.equal(signals('one'), true);
        assert.equal(signals('two'), false);

        run({ ...input, session_id: 'two' }, '--reset');
        assert.equal(signals('one'), true);

        run({ ...input, session_id: 'one' }, '--reset');
        assert.equal(signals('one'), false);
    });
}

test('off turns alerts off for the calling chat only', (t) => {
    const { shell, signals } = chats(t);
    shell('one', 'npm run alerts -- on');
    shell('two', 'npm run alerts -- on');
    shell('one', 'npm run alerts -- off');
    assert.equal(signals('one'), false);
    assert.equal(signals('two'), true);
});

test('off --all turns alerts off for every chat', (t) => {
    const { shell, signals } = chats(t);
    shell('one', 'npm run alerts -- on');
    shell('two', 'npm run alerts -- on');
    shell('three', 'npm run alerts -- off --all');
    assert.equal(signals('one'), false);
    assert.equal(signals('two'), false);
});

test('any hook run drops the chats added more than 7 days ago', (t) => {
    const { flag, shell, signals } = chats(t);
    shell('old', 'npm run alerts -- on');
    shell('new', 'npm run alerts -- on', 'Bash', daysLater(1));
    assert.equal(signals('old', daysLater(6.9)), true);

    shell('other', 'echo hi', 'Bash', daysLater(7.1));
    assert.doesNotMatch(readFileSync(flag, 'utf8'), /old/);
    assert.equal(signals('new', daysLater(7.1)), true);

    shell('other', 'echo hi', 'Bash', daysLater(8.1));
    assert.ok(!existsSync(flag));
});

test('a flag file of the old format counts for no chat and is cleaned up', (t) => {
    const { flag, shell, signals } = chats(t);
    writeFileSync(flag, `${start.toISOString()}\n`);
    assert.equal(signals('one'), false);
    assert.ok(!existsSync(flag));

    writeFileSync(flag, `${start.toISOString()}\n`);
    shell('one', 'npm run alerts -- on');
    assert.equal(signals('one'), true);
    assert.equal(signals('two'), false);
});

test('a hook run leaves an empty flag file alone', (t) => {
    const { flag, signals } = chats(t);
    writeFileSync(flag, '');
    assert.equal(signals('one'), false);
    assert.ok(existsSync(flag));
});

test('a change never empties the list under a hook that is reading it', (t) => {
    const { flag, log, shell, signals } = chats(t);
    shell('one', 'npm run alerts -- on');
    const before = readFileSync(flag, 'utf8');
    const reader = openSync(flag, 'r');
    try {
        // Windows refuses to replace a file that is open, so there the change
        // gives up in the end.
        if (process.platform === 'win32') {
            assert.throws(() => shell('two', 'npm run alerts -- on'));
            assert.match(readFileSync(log, 'utf8'), /list not changed: EPERM/);
        } else shell('two', 'npm run alerts -- on');
        assert.equal(readFileSync(reader, 'utf8'), before);
    } finally {
        closeSync(reader);
    }
    assert.deepEqual(readdirSync(join(flag, '..')).sort(), [
        'alert-hook.log',
        'alert-mode-on',
    ]);
    assert.equal(signals('one'), true);
});

test('a hook that cannot drop an old chat from the list still signals', (t) => {
    const { flag, shell, signals } = chats(t);
    shell('old', 'npm run alerts -- on');
    shell('new', 'npm run alerts -- on', 'Bash', daysLater(1));
    const reader = openSync(flag, 'r');
    try {
        assert.equal(signals('new', daysLater(7.1)), true);
    } finally {
        closeSync(reader);
    }
});

test('a change waits for another program that has the list open briefly', async (t) => {
    const { flag, shell, signals } = chats(t);
    shell('one', 'npm run alerts -- on');
    const reader = spawn(
        process.execPath,
        [
            '-e',
            `require('node:fs').openSync(process.argv[1], 'r');
console.log('open');
setTimeout(() => {}, 100);`,
            flag,
        ],
        { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true },
    );
    const exited = once(reader, 'exit');
    await once(reader.stdout, 'data');
    shell('two', 'npm run alerts -- on');
    assert.equal(signals('one'), true);
    assert.equal(signals('two'), true);
    await exited;
});

test('alerts commands are read in the syntax of either shell', (t) => {
    const { shell, signals } = chats(t);
    for (const [tool, command] of [
        ['Bash', 'cd /c/repo && npm run alerts -- on'],
        ['Bash', 'X=1 npm --prefix /c/repo run -s alerts -- "on" 2>&1 | tail'],
        ['Bash', "bash -c 'npm run alerts -- on'"],
        ['Bash', 'npm run alerts -- off; npm run alerts -- on'],
        ['Bash', 'node scripts/attention-signal.mjs on'],
        ['PowerShell', "Set-Location C:\\repo; npm.cmd run alerts '--' on"],
        ['PowerShell', 'node C:\\repo\\scripts\\attention-signal.mjs on'],
    ] as const) {
        shell('one', command, tool);
        assert.equal(signals('one'), true, command);
        shell('one', 'npm run alerts -- off', tool);
        assert.equal(signals('one'), false, command);
    }
    for (const command of [
        'echo "npm run alerts -- on"',
        'git commit -F - <<EOF\nnpm run alerts -- on\nEOF',
        'npm run alerts',
        'npm run alerts -- --test',
        'npm run lint -- on',
        'npm test alerts on',
    ]) {
        shell('one', command);
        assert.equal(signals('one'), false, command);
    }
});

test('each log line names its chat, and other shell calls log nothing', (t) => {
    const { log, run, shell, signals } = chats(t);
    shell('one', 'npm run alerts -- on');
    shell('one', 'echo hi');
    signals('two');
    shell('two', 'npm run alerts -- off --all', 'PowerShell');
    run(
        { session_id: 'one', hook_event_name: 'SessionEnd', reason: 'clear' },
        '--reset',
    );
    run({ hook_event_name: 'Stop' });
    assert.deepEqual(
        readFileSync(log, 'utf8')
            .trimEnd()
            .split('\n')
            .map((line) => line.slice(line.indexOf(' ') + 1)),
        [
            'PreToolUse session=one flag=no reason=turned on',
            'Notification session=two flag=no reason=none',
            'PreToolUse session=two flag=no reason=turned off for every chat',
            'SessionEnd session=one flag=no reason=reset source=clear',
            'Stop session=unknown flag=no reason=none',
        ],
    );
});

test('the script turns alerts on through its hook and says whether that worked', (t) => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'alert-script-')));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    execFileSync('git', ['init', '-q'], { cwd: root, windowsHide: true });
    mkdirSync(join(root, 'scripts'));
    for (const name of ['attention-signal.mjs', 'shell-commands.mjs'])
        cpSync(
            fileURLToPath(new URL(`../scripts/${name}`, import.meta.url)),
            join(root, 'scripts', name),
        );
    const script = (args: string[], input = '', session = 'one') =>
        spawnSync(
            process.execPath,
            [join(root, 'scripts', 'attention-signal.mjs'), ...args],
            {
                cwd: root,
                input,
                encoding: 'utf8',
                windowsHide: true,
                env: { ...process.env, CLAUDE_CODE_SESSION_ID: session },
            },
        );
    const hook = (command: string) =>
        script(
            [],
            JSON.stringify({
                session_id: 'one',
                hook_event_name: 'PreToolUse',
                tool_name: 'Bash',
                tool_input: { command },
            }),
        );

    const unhooked = script(['on']);
    assert.equal(unhooked.status, 1);
    assert.match(unhooked.stderr, /Alert mode is still off for this chat/);

    assert.equal(hook('npm run alerts -- on').status, 0);
    const on = script(['on']);
    assert.equal(on.status, 0, on.stderr);
    assert.match(on.stdout, /Alert mode is on for this chat/);
    assert.equal(script(['on'], '', 'two').status, 1);

    // From a terminal, without a hook.
    const all = script(['off', '--all'], '', '');
    assert.equal(all.status, 0, all.stderr);
    assert.match(all.stdout, /off for every chat/);
    assert.equal(script(['on']).status, 1);
});
