// Claude Code hook: shows a signal that can be seen from across the room when
// the agent needs the developer. See "Status messages and the attention
// signal" in docs/conventions.md.
//
// - Stop: signals when the last message's "Needed from you" section asks for
//   something (anything but "Nothing…").
// - Notification (permission prompts) and PreToolUse on AskUserQuestion:
//   always signal.
//
// Alert mode is off by default: `npm run alerts -- on` turns it on for the
// current chat and `npm run alerts -- off` turns it off. The SessionStart hook
// (`--reset`) turns it off whenever a chat starts or is cleared. Set
// CLAUDE_ATTENTION_SIGNAL=off to block it entirely. Never fails the hook.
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
        windowsHide: true,
    }).trim();
    return join(resolve(cwd, common), 'alert-mode-on');
}

// One line per hook run, beside the flag: the first place to look when an
// alert is missing.
export function alertLogPath(cwd = here) {
    return join(dirname(alertFlagPath(cwd)), 'alert-hook.log');
}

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
    const lines = readFileSync(log, 'utf8').trimEnd().split('\n');
    if (lines.length > maxLines) {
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

function signal(reason) {
    const env = { ...process.env, ATTENTION_REASON: reason.slice(0, 160) };
    const os = platform();
    let child;
    if (os === 'win32') {
        child = spawn(
            'powershell.exe',
            [
                '-NoProfile',
                '-ExecutionPolicy',
                'Bypass',
                '-File',
                join(here, 'attention-signal.ps1'),
            ],
            // PowerShell's own -WindowStyle Hidden would hide the signal
            // window too; windowsHide hides only the console.
            { env, detached: true, stdio: 'ignore', windowsHide: true },
        );
    } else if (os === 'darwin') {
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

async function main() {
    const [command] = process.argv.slice(2);
    if (command === 'on' || command === 'off') {
        setAlertMode(command === 'on');
        console.log(`Alert mode is ${command}.`);
        return;
    }
    if (command === '--reset') {
        setAlertMode(false);
        return;
    }
    if (process.env.CLAUDE_ATTENTION_SIGNAL === 'off') return;
    const flagFound = existsSync(alertFlagPath());
    let raw = '';
    for await (const chunk of process.stdin) raw += chunk;
    const input = raw.trim() ? JSON.parse(raw) : {};
    if (process.argv.includes('--test')) input.hook_event_name ??= 'Test';
    const event = input.hook_event_name ?? 'unknown';
    let reason = null;
    try {
        if (flagFound || command === '--test') {
            reason =
                input.hook_event_name === 'Test'
                    ? 'This is a test of the attention signal'
                    : reasonFor(input);
        }
    } finally {
        try {
            logHookRun(alertLogPath(), { event, flagFound, reason });
        } catch {}
    }
    if (reason) signal(reason);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    main().catch(() => {});
}
