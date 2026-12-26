// Records the JSON that Claude Code sends to hooks, for the fixtures in
// tests/fixtures/hook-input/. Usage, in a terminal: node scripts/record-hook-input.mjs
//
// It starts an interactive Claude Code session whose extra settings
// (`--settings`) wire this script, as `--record <folder>`, to the same events
// and matchers as .claude/settings.json. The project's own hooks run beside it
// as usual. Each input is saved exactly as sent in a new folder under
// .scratch/hook-input/, which Git ignores: scrub personal values before
// committing any of it. When the session ends, it lists what was recorded.
import { spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(import.meta.url);
const root = dirname(dirname(script));

const prompt = [
    'This session only records hook input, so skip the project workflow and do just this:',
    '1. Use the AskUserQuestion tool to ask which colour I prefer, blue or green.',
    '2. After I answer, run exactly `echo hook-recording` with the Bash tool.',
    '3. Then reply with the single word Done, also if I refuse the command.',
].join('\n');

/** @type {[string, RegExp][]} */
const wanted = [
    ['question', /-PreToolUse\.AskUserQuestion\.json$/],
    [
        'permission prompt (fires after about 6 seconds without a key press)',
        /-Notification\.permission_prompt\.json$/,
    ],
    ['session end from /clear', /-SessionEnd\.clear\.json$/],
    ['session start from /clear', /-SessionStart\.clear\.json$/],
    ['session end from /exit', /-SessionEnd\.(?!clear\.)[^.]+\.json$/],
];

/**
 * Settings that record every event and matcher `project` wires a hook to. The
 * ask rules make the session's one command prompt even where an allow rule or
 * a read-only check would let it run.
 *
 * @param {{ hooks: Record<string, { matcher?: string }[]> }} project
 * @param {string} dir
 */
export function recorderSettings(project, dir) {
    // Hook commands run in Git Bash on Windows, where a backslash escapes.
    const path = (/** @type {string} */ name) => name.replaceAll('\\', '/');
    const command = `node "${path(script)}" --record "${path(dir)}"`;
    const hooks = Object.fromEntries(
        Object.entries(project.hooks).map(([event, groups]) => [
            event,
            groups.map(({ matcher }) => ({
                ...(matcher === undefined ? {} : { matcher }),
                hooks: [{ type: 'command', command, timeout: 10 }],
            })),
        ]),
    );
    const ask = ['Bash', 'PowerShell'].map(
        (tool) => `${tool}(echo hook-recording*)`,
    );
    return { permissions: { ask }, hooks };
}

/**
 * Saves one hook input as `<time>-<process>-<Event>.<matcher>.json`.
 *
 * @param {string} raw
 * @param {string} dir
 */
function record(raw, dir) {
    let name = 'unreadable.txt';
    try {
        const input = JSON.parse(raw);
        const matched =
            input.tool_name ??
            input.notification_type ??
            input.source ??
            input.reason;
        name = `${[input.hook_event_name, matched]
            .filter(Boolean)
            .join('.')
            .replace(/[^\w.-]/g, '_')}.json`;
    } catch {}
    const time = new Date().toISOString().replaceAll(':', '-');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${time}-${process.pid}-${name}`), raw);
}

/**
 * @param {string} dir
 * @returns {{ complete: boolean, text: string }}
 */
export function recordingReport(dir) {
    const files = readdirSync(dir);
    const lines = wanted.map(([label, pattern]) => {
        const found = files.some((file) => pattern.test(file));
        return { found, text: `${found ? 'recorded' : 'MISSING '}  ${label}` };
    });
    return {
        complete: lines.every((line) => line.found),
        text: lines.map((line) => line.text).join('\n'),
    };
}

/** Claude Code from PATH, or else from the newest VS Code extension. */
function findClaude() {
    const program = process.platform === 'win32' ? 'claude.exe' : 'claude';
    const extensions = join(homedir(), '.vscode', 'extensions');
    const bundled = existsSync(extensions)
        ? readdirSync(extensions)
              .filter((name) => name.startsWith('anthropic.claude-code-'))
              .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
              .map((name) =>
                  join(extensions, name, 'resources', 'native-binary'),
              )
        : [];
    return [...(process.env.PATH ?? '').split(delimiter), ...bundled]
        .filter(Boolean)
        .map((folder) => join(folder, program))
        .find((file) => existsSync(file));
}

function runSession() {
    const claude = findClaude();
    if (!claude) {
        console.error('Claude Code was found neither on PATH nor in VS Code.');
        return 1;
    }
    const run = new Date().toISOString().replace(/[:.]/g, '-');
    const dir = join(root, '.scratch', 'hook-input', run);
    const settings = join(root, '.scratch', 'hook-input', `${run}.settings`);
    mkdirSync(dir, { recursive: true });
    const project = JSON.parse(
        readFileSync(join(root, '.claude', 'settings.json'), 'utf8'),
    );
    writeFileSync(
        settings,
        JSON.stringify(recorderSettings(project, dir), null, 4),
    );
    const session = spawnSync(
        claude,
        [
            '--settings',
            settings,
            '--permission-mode',
            'manual',
            '--model',
            'haiku',
            prompt,
        ],
        { cwd: root, stdio: 'inherit', windowsHide: true },
    );
    if (session.error) console.error(session.error.message);
    const { complete, text } = recordingReport(dir);
    console.log(`\n${text}\n\nSaved in ${dir}`);
    console.log(
        complete
            ? 'Everything was recorded.'
            : 'Something is missing: run the same command again.',
    );
    return complete ? 0 : 1;
}

async function main() {
    const [mode, dir] = process.argv.slice(2);
    if (mode !== '--record') {
        process.exitCode = runSession();
        return;
    }
    // As a hook: print nothing and never fail, so that the session and the
    // project's own hooks go on as if this one were not there.
    try {
        const chunks = [];
        for await (const chunk of process.stdin) chunks.push(chunk);
        if (dir) record(Buffer.concat(chunks).toString('utf8'), dir);
    } catch {}
}

if (import.meta.main) await main();
