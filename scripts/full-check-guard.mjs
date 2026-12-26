// Claude Code PreToolUse hook (Bash and PowerShell): blocks a full
// `npm run check` in the foreground, which outlasts the command time limit.
// See docs/conventions/always.md. Exit code 2 blocks with the reason on
// stderr. Any failure to decide allows the command.
import { fileURLToPath } from 'node:url';
import { segments } from './branch-guard.mjs';

export const reason =
    'Run the full `npm run check` as a background command: set `run_in_background` to true on this call, on its own, and wait for the completion notice. In the foreground it outlasts the 10-minute command limit (see docs/conventions/always.md). `npm run check:quick`, `npm run check:normal` and named checks (`npm run check -- lint test`) may run in the foreground.';

/** Removes text that is data and not commands, and joins continued lines. */
function commandText(command, tool) {
    const text = command.replace(/\r\n/g, '\n');
    const withoutData =
        tool === 'PowerShell'
            ? text.replace(/@(["'])\n[\s\S]*?\n\1@/g, "''").replace(/`\n/g, ' ')
            : text
                  .replace(
                      /(?<!<)<<-?[ \t]*\\?(["']?)([A-Za-z_]\w*)\1([^\n]*)\n(?:[\s\S]*?\n)??\t*\2(?=\n|$)/g,
                      '$3',
                  )
                  .replace(/\\\n/g, ' ');
    // `2>&1` would otherwise split the command at its `&`.
    return withoutData.replace(/\d?>&\d/g, ' ');
}

/** The file name of a program, without folder or Windows extension. */
const programName = (word) =>
    word
        .split(/[\\/]/)
        .pop()
        .toLowerCase()
        .replace(/\.(exe|cmd|bat|ps1)$/, '');

/** Words that may come before the program in a command. */
const prefixes = new Set([
    '!',
    'if',
    'then',
    'else',
    'elif',
    'do',
    'while',
    'time',
    'env',
    'nohup',
    'command',
    'exec',
]);

/** The words of a command from its program on, without redirections. */
function programWords(words) {
    const result = [];
    for (let i = 0; i < words.length; i++) {
        if (words[i].startsWith('#')) break;
        const redirection = /^(\d|&)?(>>?|<)(.*)$/.exec(words[i]);
        if (redirection) {
            if (!redirection[3]) i++;
            continue;
        }
        // Grouping: `(cd x && npm run check)`, `{ npm run check; }`.
        const word = words[i].replace(/^(\$?\(|\{)+|[)}]+$/g, '');
        if (word) result.push(word);
    }
    while (result.length) {
        const [first, second] = result;
        if (prefixes.has(first) || /^\w+=/.test(first)) result.shift();
        else if (first === 'timeout') result.splice(0, 2);
        else if (first.startsWith('$') && second === '=') result.splice(0, 2);
        else break;
    }
    return result;
}

/** npm options whose value is the next word. */
const optionsWithValue = new Set([
    '--prefix',
    '-C',
    '-w',
    '--workspace',
    '--loglevel',
]);

/** The arguments that are neither options nor their values. */
function positionals(args) {
    const result = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--') return [...result, ...args.slice(i + 1)];
        if (optionsWithValue.has(args[i])) i++;
        else if (!args[i].startsWith('-')) result.push(args[i]);
    }
    return result;
}

/** The command that a nested shell such as `bash -c` runs, if it is one. */
function nestedCommand(program, args) {
    const flags = {
        bash: /^-[a-z]*c$/,
        sh: /^-[a-z]*c$/,
        pwsh: /^-(c|command)$/i,
        powershell: /^-(c|command)$/i,
        cmd: /^\/{1,2}c$/i,
    };
    if (!Object.hasOwn(flags, program)) return undefined;
    const at = args.findIndex((arg) => flags[program].test(arg));
    if (at < 0) return undefined;
    // Bash runs one string; the others run the rest of the line.
    return program === 'bash' || program === 'sh'
        ? args[at + 1]
        : args.slice(at + 1).join(' ');
}

/** Whether one command of `words` runs every check. */
function runsFullCheck(words, tool) {
    const [first, ...args] = programWords(words);
    if (!first) return false;
    const program = programName(first);
    const nested = nestedCommand(program, args);
    if (nested !== undefined) return runsAnywhere(nested, tool);
    if (program === 'npm') {
        const [subcommand, script, ...rest] = positionals(args);
        return (
            ['run', 'run-script', 'rum', 'urn'].includes(subcommand) &&
            script === 'check' &&
            rest.length === 0
        );
    }
    // The script behind `npm run check`; every argument names a level or check.
    return (
        program === 'node' &&
        /(^|[\\/])scripts[\\/]check\.mjs$/.test(args[0] ?? '') &&
        args.length === 1
    );
}

function runsAnywhere(command, tool) {
    const escape = tool === 'PowerShell' ? '`' : '\\';
    return segments(commandText(command, tool), escape).some((words) =>
        runsFullCheck(words, tool),
    );
}

/**
 * Decides on a command of the `tool` Bash or PowerShell; `background` is the
 * call's `run_in_background`.
 */
export function checkCommand(
    command,
    { tool = 'Bash', background = false } = {},
) {
    return !background && runsAnywhere(command, tool)
        ? { blocked: true, reason }
        : { blocked: false };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    let input = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) input += chunk;
    try {
        const event = JSON.parse(input);
        const command = event?.tool_input?.command;
        if (typeof command === 'string') {
            const result = checkCommand(command, {
                tool: event.tool_name,
                background: event.tool_input.run_in_background === true,
            });
            if (result.blocked) {
                console.error(result.reason);
                process.exit(2);
            }
        }
    } catch {
        // Not decidable: allow.
    }
}
