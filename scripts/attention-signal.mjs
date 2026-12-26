// Claude Code hook: shows a signal that can be seen from across the room when
// the agent needs the developer. See "Status messages and the attention
// signal" in docs/conventions/always.md and "Alert mode" in docs/conventions/coordinator.md.
//
// - Stop: signals when the last message's "Needed from you" section asks for
//   something (anything but "Nothing…").
// - Notification (permission prompts) and PreToolUse on AskUserQuestion:
//   always signal.
//
// Alert mode is off by default and is per repository: the flag lives in the
// shared git folder, so `npm run alerts -- on` turns it on for every chat in
// the main folder and its worktrees, and `npm run alerts -- off` turns it
// off. The SessionStart hook (`--reset`) turns it off whenever any chat in
// the repository starts or is cleared, including one in a worktree or a
// headless `claude -p` run. Set CLAUDE_ATTENTION_SIGNAL=off to block it
// entirely. Never fails the hook.
import { execFileSync, spawn } from 'node:child_process';
import {
    appendFileSync,
    existsSync,
    mkdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// The flag lives in the repository's shared git folder, so the main folder
// and every worktree's copy of this script see the same alert mode.
export function alertFlagPath(cwd = here) {
    const common = execFileSync('git', ['rev-parse', '--git-common-dir'], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
    }).trim();
    return join(resolve(cwd, common), 'alert-mode-on');
}

// One line per hook run, beside the flag: the first place to look when an
// alert is missing.
export function alertLogPath(cwd = here) {
    return logPathFor(alertFlagPath(cwd));
}

const logPathFor = (flag) => join(dirname(flag), 'alert-hook.log');

export function logHookRun(
    log,
    { event, flagFound, reason },
    now = new Date(),
    maxLines = 300,
) {
    const text = (reason ?? 'none').replace(/\s+/g, ' ').slice(0, 160);
    const line = `${now.toISOString()} ${event} flag=${flagFound ? 'yes' : 'no'} reason=${text}\n`;
    mkdirSync(dirname(log), { recursive: true });
    appendFileSync(log, line);
    // Trimming only past twice the limit keeps the rewrite rare, so hooks
    // running at the same time seldom race on it (a line appended between
    // one run's read and its write would be lost).
    const lines = readFileSync(log, 'utf8').trimEnd().split('\n');
    if (lines.length > 2 * maxLines) {
        writeFileSync(log, `${lines.slice(-maxLines).join('\n')}\n`);
    }
}

export function setAlertMode(on, flag = alertFlagPath()) {
    if (on) {
        mkdirSync(dirname(flag), { recursive: true });
        writeFileSync(flag, `${new Date().toISOString()}\n`);
    } else {
        rmSync(flag, { force: true });
    }
}

export function neededFromYou(text) {
    const lines = text.split(/\r?\n/);
    const start = lines.findIndex((line) =>
        /^\s*(#{1,6}\s*|\*\*)\s*Needed from you\b/i.test(line),
    );
    if (start === -1) return null;
    const body = [];
    for (const line of lines.slice(start + 1)) {
        if (/^\s*(#{1,6}\s|\*\*[^*]+\*\*\s*$)/.test(line)) break;
        if (line.trim()) body.push(line.trim().replace(/^[-*]\s+/, ''));
    }
    const first = body[0] ?? '';
    if (!first || /^nothing\b/i.test(first)) return null;
    return first;
}

function lastAssistantText(transcriptPath) {
    const lines = readFileSync(transcriptPath, 'utf8').trim().split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
        let entry;
        try {
            entry = JSON.parse(lines[i]);
        } catch {
            continue;
        }
        if (entry.type !== 'assistant' || entry.isSidechain) continue;
        const content = entry.message?.content;
        const text = Array.isArray(content)
            ? content
                  .filter((part) => part.type === 'text')
                  .map((part) => part.text)
                  .join('\n')
            : typeof content === 'string'
              ? content
              : '';
        if (text.trim()) return text;
    }
    return '';
}

export function reasonFor(input) {
    const event = input.hook_event_name;
    if (event === 'Notification') return input.message || 'Claude is waiting';
    if (event === 'PreToolUse') return 'Claude has a question for you';
    if (event === 'Stop') {
        const text =
            typeof input.last_assistant_message === 'string'
                ? input.last_assistant_message
                : input.transcript_path
                  ? lastAssistantText(input.transcript_path)
                  : '';
        return neededFromYou(text);
    }
    return null;
}

/**
 * The PowerShell command that shows the Windows signal. Claude Code stops a
 * hook's whole process tree when the hook exits, which takes a detached child
 * with it, so the window starts through WMI (`Win32_Process.Create`), outside
 * that tree. WMI passes no environment, so the reason goes as base64.
 *
 * @param {string} reason
 * @param {string} script path of attention-signal.ps1
 */
export function windowsSignalCommand(reason, script) {
    const encoded = Buffer.from(reason, 'utf8').toString('base64');
    const commandLine = `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${script}" -ReasonBase64 ${encoded}`;
    const quoted = `'${commandLine.replaceAll("'", "''")}'`;
    return [
        '$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }',
        `Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ${quoted}; ProcessStartupInformation = $startup } | Out-Null`,
    ].join('; ');
}

function signal(reason) {
    const text = reason.slice(0, 160);
    const os = platform();
    if (os === 'win32') {
        try {
            execFileSync(
                'powershell.exe',
                [
                    '-NoProfile',
                    '-ExecutionPolicy',
                    'Bypass',
                    '-Command',
                    windowsSignalCommand(
                        text,
                        join(here, 'attention-signal.ps1'),
                    ),
                ],
                { stdio: 'ignore', windowsHide: true, timeout: 8000 },
            );
        } catch {}
        return;
    }
    let child;
    if (os === 'darwin') {
        const quoted = JSON.stringify(reason);
        child = spawn(
            'osascript',
            [
                '-e',
                `display notification ${quoted} with title "Claude needs you" sound name "Glass"`,
            ],
            { windowsHide: true, detached: true, stdio: 'ignore' },
        );
    } else {
        child = spawn(
            'notify-send',
            ['-u', 'critical', 'Claude needs you', reason],
            { windowsHide: true, detached: true, stdio: 'ignore' },
        );
    }
    child.on('error', () => {});
    child.unref();
}

/**
 * One run of the script: `command` is `on`, `off`, `--reset`, `--test` or
 * none (a hook), `raw` the hook input from stdin. Logs one line and returns
 * the reason to signal, or null.
 *
 * @param {{ command?: string | undefined, raw: string, env?: Record<string, string | undefined>,
 *   flag: string, log?: string, now?: Date }} run
 */
export function runHook({
    command,
    raw,
    env = process.env,
    flag,
    log = logPathFor(flag),
    now = new Date(),
}) {
    const flagFound = existsSync(flag);
    let input = {};
    let reason = null;
    let note = null;
    try {
        input = raw.trim() ? JSON.parse(raw) : {};
    } catch {
        note = 'bad-input';
    }
    if (command === '--test') input.hook_event_name ??= 'Test';
    let event = input.hook_event_name ?? 'unknown';
    try {
        if (command === 'on' || command === 'off') {
            event = 'alerts';
            setAlertMode(command === 'on', flag);
            note = `turned ${command}`;
        } else if (command === '--reset') {
            event = input.hook_event_name ?? 'SessionStart';
            setAlertMode(false, flag);
            note = `reset source=${input.source ?? 'unknown'}`;
        } else if (env.CLAUDE_ATTENTION_SIGNAL === 'off') {
            note = 'disabled-by-env';
        } else if (!note && (flagFound || command === '--test')) {
            reason =
                input.hook_event_name === 'Test'
                    ? 'This is a test of the attention signal'
                    : reasonFor(input);
        }
    } finally {
        try {
            logHookRun(log, { event, flagFound, reason: reason ?? note }, now);
        } catch {}
    }
    return reason;
}

async function main() {
    const [command] = process.argv.slice(2);
    let raw = '';
    if (command !== 'on' && command !== 'off' && !process.stdin.isTTY) {
        for await (const chunk of process.stdin) raw += chunk;
    }
    const test = process.argv.includes('--test') ? '--test' : command;
    const reason = runHook({ command: test, raw, flag: alertFlagPath() });
    if (command === 'on' || command === 'off') {
        console.log(`Alert mode is ${command}.`);
    }
    if (reason) signal(reason);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    main().catch(() => {});
}
