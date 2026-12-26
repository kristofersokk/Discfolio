// Claude Code hook: shows a signal that can be seen from across the room when
// the agent needs the developer. See "Status messages and the attention
// signal" in docs/conventions/always.md and "Alert mode" in docs/conventions/coordinator.md.
//
// - Stop: signals when the last message's "Needed from you" section asks for
//   something (anything but "Nothing…").
// - Notification (permission prompts) and PreToolUse on AskUserQuestion:
//   always signal.
//
// Alert mode is off by default and is per chat: the flag file in the shared
// git folder lists the session ids that have it on. This script also runs as
// a PreToolUse hook on Bash and PowerShell, where it sees the chat run
// `npm run alerts -- on` or `off` and adds or removes that chat's session id;
// `off --all` clears the list. Subagents run in their parent's session, so
// they share its alert mode. The SessionStart (startup, clear) and SessionEnd
// hooks (`--reset`) remove only their own chat, and every hook run drops the
// chats added more than 7 days ago. Set CLAUDE_ATTENTION_SIGNAL=off to block
// the signal entirely. Never fails the hook.
import { execFileSync, spawn } from 'node:child_process';
import {
    appendFileSync,
    mkdirSync,
    readFileSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    nestedCommand,
    programName,
    shellCommands,
    withoutPrefixes,
} from './shell-commands.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const maxAge = 7 * 24 * 60 * 60 * 1000;
const shellTools = new Set(['Bash', 'PowerShell']);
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
// alert is missing. A shell call without an alerts command writes none, since
// those would push the other lines out.
export function alertLogPath(cwd = here) {
    return logPathFor(alertFlagPath(cwd));
}

const logPathFor = (flag) => join(dirname(flag), 'alert-hook.log');

export function logHookRun(
    log,
    { event, session, flagFound, reason },
    now = new Date(),
    maxLines = 300,
) {
    const text = (reason ?? 'none').replace(/\s+/g, ' ').slice(0, 160);
    const line = `${now.toISOString()} ${event} session=${session ?? 'unknown'} flag=${flagFound ? 'yes' : 'no'} reason=${text}\n`;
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

/**
 * Runs a file operation again for up to half a second while Windows refuses it
 * because another hook has the file open.
 *
 * @template T
 * @param {() => T} operation
 * @returns {T}
 */
function whileFileBusy(operation) {
    const deadline = Date.now() + 500;
    while (true) {
        try {
            return operation();
        } catch (error) {
            if (
                !['EPERM', 'EACCES', 'EBUSY'].includes(error?.code) ||
                Date.now() >= deadline
            )
                throw error;
        }
        // Hooks run synchronously, so this blocks instead of awaiting a timer.
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
}

/**
 * The chats that have alert mode on: each session id with the time it was
 * added. The file has one `<time> <session id>` line for each. Lines older
 * than 7 days are removed from it, and so is the lone time that the file held
 * when alert mode was per repository.
 *
 * @param {string} flag
 * @param {Date} now
 * @returns {Map<string, string>}
 */
function readSessions(flag, now) {
    const sessions = new Map();
    let text;
    try {
        text = whileFileBusy(() => readFileSync(flag, 'utf8'));
    } catch (error) {
        if (error?.code === 'ENOENT') return sessions;
        throw error;
    }
    let outdated = false;
    for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        const [time, session] = line.trim().split(' ');
        if (session && now.getTime() - Date.parse(time) <= maxAge)
            sessions.set(session, time);
        else outdated = true;
    }
    if (outdated) {
        try {
            writeSessions(flag, sessions);
        } catch {
            // The next hook run cleans up; this one still has to signal.
        }
    }
    return sessions;
}

/**
 * Replaces the list in one step, so that a hook reading it at the same time
 * finds the old list or the new one, never an empty or partly written file.
 *
 * @param {string} flag
 * @param {Map<string, string>} sessions
 */
function writeSessions(flag, sessions) {
    if (!sessions.size)
        return whileFileBusy(() => rmSync(flag, { force: true }));
    mkdirSync(dirname(flag), { recursive: true });
    const lines = [...sessions].map(([session, time]) => `${time} ${session}`);
    const temporary = `${flag}.${process.pid}.tmp`;
    try {
        writeFileSync(temporary, `${lines.join('\n')}\n`);
        whileFileBusy(() => renameSync(temporary, flag));
    } catch (error) {
        rmSync(temporary, { force: true });
        throw error;
    }
}

/**
 * What the alerts commands in an agent's shell call ask for, in order: `on`,
 * `off` or `off --all`. They are `npm run alerts -- on` and this script run
 * with node.
 *
 * @param {string} text
 * @param {string} tool
 * @returns {string[]}
 */
function alertCommands(text, tool) {
    return shellCommands(text, tool).flatMap((found) => {
        const { words } = withoutPrefixes(found.words, tool);
        if (!words.length) return [];
        const nested = nestedCommand(words);
        if (nested) return alertCommands(nested.text, nested.tool);
        const program = programName(words[0]);
        const start = program === 'npm' ? words.indexOf('run') : 0;
        if (start < 0 || (program !== 'npm' && program !== 'node')) return [];
        const [script = '', mode] = words
            .slice(start + 1)
            .filter((word) => !word.startsWith('-'));
        const isAlerts =
            program === 'npm'
                ? script === 'alerts'
                : /(^|[\\/])attention-signal\.mjs$/.test(script);
        if (!isAlerts || (mode !== 'on' && mode !== 'off')) return [];
        return mode === 'off' && words.includes('--all') ? ['off --all'] : mode;
    });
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
 * One run of the script: `command` is `--reset`, `--test` or none (a hook),
 * `raw` the hook input from stdin. Logs one line, unless it is a shell call
 * that leaves alert mode as it is, and returns the reason to signal, or null.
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
    let input = {};
    let reason = null;
    let note = null;
    try {
        input = raw.trim() ? JSON.parse(raw) : {};
    } catch {
        note = 'bad-input';
    }
    if (command === '--test') input.hook_event_name ??= 'Test';
    const event = input.hook_event_name ?? 'unknown';
    const session = input.session_id;
    let flagFound = false;
    let logged = true;
    try {
        const sessions = readSessions(flag, now);
        const save = () => {
            try {
                writeSessions(flag, sessions);
            } catch (error) {
                note = `list not changed: ${error?.code ?? error}`;
                throw error;
            }
        };
        flagFound = sessions.has(session);
        if (event === 'PreToolUse' && shellTools.has(input.tool_name)) {
            const commands = alertCommands(
                input.tool_input?.command ?? '',
                input.tool_name,
            );
            logged = commands.length > 0;
            for (const wanted of commands) {
                if (wanted === 'off --all') {
                    sessions.clear();
                    note = 'turned off for every chat';
                } else if (!session) {
                    note = 'no-session-id';
                } else {
                    if (wanted === 'on')
                        sessions.set(session, now.toISOString());
                    else sessions.delete(session);
                    note = `turned ${wanted}`;
                }
            }
            if (logged) save();
        } else if (command === '--reset') {
            if (sessions.delete(session)) save();
            note = `reset source=${input.source ?? input.reason ?? 'unknown'}`;
        } else if (env.CLAUDE_ATTENTION_SIGNAL === 'off') {
            note = 'disabled-by-env';
        } else if (!note && (flagFound || command === '--test')) {
            reason =
                event === 'Test'
                    ? 'This is a test of the attention signal'
                    : reasonFor(input);
        }
    } finally {
        try {
            if (logged)
                logHookRun(
                    log,
                    { event, session, flagFound, reason: reason ?? note },
                    now,
                );
        } catch {}
    }
    return reason;
}

/**
 * `npm run alerts -- on` or `off` itself. The hook that saw the command has
 * already changed the list, so this only says whether the chat `session` is on
 * it; `off --all` also clears the list here, so it works in a terminal.
 *
 * @param {{ mode: 'on' | 'off', all: boolean, session: string | undefined,
 *   flag: string, now?: Date }} run
 * @returns {{ ok: boolean, message: string }}
 */
function runCommand({ mode, all, session, flag, now = new Date() }) {
    const flagFound = readSessions(flag, now).has(session ?? '');
    const report = (ok, message, reason) => {
        try {
            logHookRun(
                logPathFor(flag),
                { event: 'alerts', session, flagFound, reason },
                now,
            );
        } catch {}
        return { ok, message };
    };
    if (mode === 'off' && all) {
        writeSessions(flag, new Map());
        return report(
            true,
            'Alert mode is off for every chat.',
            'turned off for every chat',
        );
    }
    if (!session)
        return report(
            false,
            'Alert mode is per chat, so ask the agent in the chat to run this. `npm run alerts -- off --all` works anywhere.',
            `${mode}: not run in a chat`,
        );
    if (flagFound === (mode === 'on'))
        return report(true, `Alert mode is ${mode} for this chat.`, mode);
    return report(
        false,
        `Alert mode is still ${flagFound ? 'on' : 'off'} for this chat: the PreToolUse hook in .claude/settings.json did not see this command. Run it as a command of its own from the agent's shell; if that fails too, restart the chat to load the hook.`,
        `${mode}: the hook did not see it`,
    );
}

async function main() {
    const args = process.argv.slice(2);
    const [command] = args;
    const flag = alertFlagPath();
    if (command === 'on' || command === 'off') {
        const { ok, message } = runCommand({
            mode: command,
            all: args.includes('--all'),
            session: process.env.CLAUDE_CODE_SESSION_ID,
            flag,
        });
        if (ok) console.log(message);
        else console.error(message);
        process.exitCode = ok ? 0 : 1;
        return;
    }
    let raw = '';
    if (!process.stdin.isTTY) {
        for await (const chunk of process.stdin) raw += chunk;
    }
    const test = args.includes('--test') ? '--test' : command;
    const reason = runHook({ command: test, raw, flag });
    if (reason) signal(reason);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    main().catch(() => {});
}
