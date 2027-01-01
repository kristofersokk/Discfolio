import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test, type TestContext } from 'node:test';

const { listProcesses, parsePsOutput } = (await import(
    new URL('../scripts/processes.mjs', import.meta.url).href
)) as typeof import('../scripts/processes.mjs');
const { matchProcesses } = (await import(
    new URL('../scripts/worktree-clean.mjs', import.meta.url).href
)) as typeof import('../scripts/worktree-clean.mjs');

// `listProcesses` has `ps` print UTC.
const at = (...time: [number, number, number, number, number, number]) =>
    Date.UTC(...time);

/** Sets environment variables until the test ends. */
function setEnv(context: TestContext, values: Record<string, string>) {
    for (const [name, value] of Object.entries(values)) {
        const before = process.env[name];
        context.after(() => {
            if (before === undefined) delete process.env[name];
            else process.env[name] = before;
        });
        process.env[name] = value;
    }
}

// Recorded on Ubuntu 20.04 (procps-ng 3.3.17, under WSL 2) on 2026-12-26 with
// `LC_ALL=C ps -ww -eo pid=,ppid=,lstart=,args=`. Lines were left out, none
// was changed. The times were local when recorded; the tests read them as UTC,
// which `ps` prints in the same form. Process 741 has a line break in its command line, followed by
// text that looks like a process; `ps` prints the break as a space.
const linux = `    1     0 Mon Dec 21 15:34:24 2026 /init
   47    11 Mon Dec 21 15:34:24 2026 /usr/bin/dbus-daemon --system
  734   733 Sat Dec 26 20:32:15 2026 bash -s
  740   734 Sat Dec 26 20:32:15 2026 sh repo/.claude/worktrees/25-03/my scripts/run.sh --name two  words
  741   734 Sat Dec 26 20:32:15 2026 sh -c sleep 20     99     1 Mon Dec 21 15:34:24 2026 node /repo/.claude/worktrees/25-03/x.js
`;

// The same processes, recorded with TZ set to a zone 14 days ahead, to get
// one-digit days from the real `ps`.
const linuxOneDigitDays = `    1     0 Mon Jan  4 13:34:24 2027 /init
  740   734 Sat Jan  9 18:32:15 2027 sh repo/.claude/worktrees/25-03/my scripts/run.sh --name two  words
`;

// NOT recorded: written from the source of Apple's `ps` (adv_cmds, `print.c`
// and `keyword.c`), which prints the start time with strftime's `%c`, padded
// to 28 characters.
const macosFromSource = `    1     0 Sat Dec  5 08:01:02 2026     /sbin/launchd
  512     1 Sat Dec 26 19:54:43 2026     /Applications/Some App.app/Contents/MacOS/Some App --flag
 1034   512 Sat Dec 26 19:55:01 2026     node /repo/.claude/worktrees/25-03/x.js
 1040   512 Sat Dec 26 19:55:02 2026     (zsh)
`;

test('reads the processes from recorded Linux ps output', () => {
    assert.deepEqual(parsePsOutput(linux), [
        {
            pid: 1,
            ppid: 0,
            startedAt: at(2026, 11, 21, 15, 34, 24),
            commandLine: '/init',
        },
        {
            pid: 47,
            ppid: 11,
            startedAt: at(2026, 11, 21, 15, 34, 24),
            commandLine: '/usr/bin/dbus-daemon --system',
        },
        {
            pid: 734,
            ppid: 733,
            startedAt: at(2026, 11, 26, 20, 32, 15),
            commandLine: 'bash -s',
        },
        {
            pid: 740,
            ppid: 734,
            startedAt: at(2026, 11, 26, 20, 32, 15),
            commandLine:
                'sh repo/.claude/worktrees/25-03/my scripts/run.sh --name two  words',
        },
        {
            pid: 741,
            ppid: 734,
            startedAt: at(2026, 11, 26, 20, 32, 15),
            commandLine:
                'sh -c sleep 20     99     1 Mon Dec 21 15:34:24 2026 node /repo/.claude/worktrees/25-03/x.js',
        },
    ]);
});

test('reads one-digit days', () => {
    assert.deepEqual(
        parsePsOutput(linuxOneDigitDays).map((p) => p.startedAt),
        [at(2027, 0, 4, 13, 34, 24), at(2027, 0, 9, 18, 32, 15)],
    );
});

test('reads the padded start times of macOS and command lines with spaces', () => {
    assert.deepEqual(parsePsOutput(macosFromSource), [
        {
            pid: 1,
            ppid: 0,
            startedAt: at(2026, 11, 5, 8, 1, 2),
            commandLine: '/sbin/launchd',
        },
        {
            pid: 512,
            ppid: 1,
            startedAt: at(2026, 11, 26, 19, 54, 43),
            commandLine:
                '/Applications/Some App.app/Contents/MacOS/Some App --flag',
        },
        {
            pid: 1034,
            ppid: 512,
            startedAt: at(2026, 11, 26, 19, 55, 1),
            commandLine: 'node /repo/.claude/worktrees/25-03/x.js',
        },
        {
            pid: 1040,
            ppid: 512,
            startedAt: at(2026, 11, 26, 19, 55, 2),
            commandLine: '(zsh)',
        },
    ]);
});

test('reads start times as UTC, also in the hour repeated when daylight saving ends', (context) => {
    // Clocks there go back at 01:00 UTC on 25 October 2026.
    setEnv(context, { TZ: 'Europe/Tallinn' });
    assert.deepEqual(
        parsePsOutput(
            `    5     1 Sun Oct 25 00:30:00 2026 node a.js
    6     1 Sun Oct 25 01:30:00 2026 node b.js
`,
        ).map((p) => p.startedAt),
        [at(2026, 9, 25, 0, 30, 0), at(2026, 9, 25, 1, 30, 0)],
    );
});

test('leaves out a line that does not start with two process ids', () => {
    const [first] = linux.split('\n');
    assert.deepEqual(
        parsePsOutput(
            `  PID  PPID                  STARTED COMMAND\nps: some warning\n\n${first}\n`,
        ).map((p) => p.pid),
        [1],
    );
});

test('keeps a process whose command line contains a carriage return or line separator', () => {
    assert.deepEqual(
        parsePsOutput(
            `    5     1 Sat Dec 26 20:32:15 2026 node a.js one\rtwo
    6     1 Sat Dec 26 20:32:15 2026 node b.js one\u2028two
    7     1 - node c.js one\rtwo
`,
        ).map((p) => [p.pid, p.commandLine]),
        [
            [5, 'node a.js one\rtwo'],
            [6, 'node b.js one\u2028two'],
            [7, ''],
        ],
    );
});

test('leaves a start time undefined when it is not a date', () => {
    assert.deepEqual(
        parsePsOutput('  5  1 Sat Dec 26 25:61:61 2026 node server.js\n'),
        [
            {
                pid: 5,
                ppid: 1,
                startedAt: undefined,
                commandLine: 'node server.js',
            },
        ],
    );
});

test('a process whose line has no readable start time is never matched by its command line, but still spares its ancestors', () => {
    const folder = '/repo/.claude/worktrees/25-03';
    // Without the start time, where the command line begins is a guess.
    const processes = parsePsOutput(
        `   10     1 Sat Dec 26 19:55:01 2026 editor ${folder}
   11    10 - bash ${folder}/a b c d e.sh
   12    11 Sat Dec 26 19:55:01 2026 node ${folder}/clean.mjs
   13     1 26 Dez 2026 19:55:01 node ${folder}/x.js
   14     1 Sat Dec 26 19:55:01 2026 node ${folder}/y.js
`,
    );
    assert.deepEqual(
        processes.map((p) => p.pid),
        [10, 11, 12, 13, 14],
    );
    assert.equal(processes[3]?.startedAt, undefined);
    assert.deepEqual(
        matchProcesses(processes, folder, 12).map((p) => p.pid),
        [14],
    );
});

test(
    'lists whole command lines, whatever the width of the terminal',
    { skip: process.platform === 'win32' && 'needs ps' },
    async (context) => {
        const long = `/repo/${'long/'.repeat(100)}25-031`;
        const child = spawn(
            process.execPath,
            ['-e', 'console.log(1); setInterval(() => {}, 1000)', long],
            { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true },
        );
        const exited = once(child, 'exit');
        context.after(async () => {
            child.kill();
            await exited;
        });
        await once(child.stdout, 'data');
        // The zone shows whether the start time is read in the one `ps` prints.
        setEnv(context, { COLUMNS: '60', TZ: 'Asia/Tokyo' });
        const found = listProcesses().find((p) => p.pid === child.pid);
        assert.ok(found?.commandLine?.endsWith(long), found?.commandLine);
        assert.ok(Math.abs((found?.startedAt ?? 0) - Date.now()) < 60_000);
    },
);

// Windows PowerShell writes in the OEM code page unless told otherwise, which
// turns a curly quote into `"` and so breaks the JSON of the whole list.
test(
    'lists a command line with characters outside the OEM code page',
    { skip: process.platform !== 'win32' },
    async (context) => {
        const argument = '“curly” ā';
        const child = spawn(
            process.execPath,
            [
                '-e',
                "console.log('started'); setInterval(() => {}, 1000);",
                argument,
            ],
            { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true },
        );
        const exited = once(child, 'exit');
        context.after(async () => {
            child.kill();
            await exited;
        });
        await once(child.stdout, 'data');
        const found = listProcesses().find(({ pid }) => pid === child.pid);
        assert.match(found?.commandLine ?? '', new RegExp(argument, 'u'));
    },
);
