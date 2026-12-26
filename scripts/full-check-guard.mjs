// Claude Code PreToolUse hook (Bash and PowerShell): blocks a full
// `npm run check` in the foreground, where it blocks the session for minutes and
// can outlast the command time limit.
// See docs/conventions/always.md. Exit code 2 blocks with the reason on
// stderr. Any failure to decide allows the command.
import { fileURLToPath } from 'node:url';
import { shellCommands } from './shell-commands.mjs';

export const reason =
    'Run the full `npm run check` as a background command: set `run_in_background` to true on this call, on its own, and wait for the completion notice. In the foreground it blocks the session for minutes and can outlast the command time limit (see docs/conventions/always.md). `npm run check:quick`, `npm run check:normal` and named checks (`npm run check -- lint test`) may run in the foreground.';

/** The file name of a program, without folder or Windows extension. */
const programName = (word) =>
    word
        .split(/[\\/]/)
        .pop()
        .toLowerCase()
        .replace(/\.(exe|cmd|bat|ps1)$/, '');

/**
 * Programs that run the command in their arguments: the options whose value is
 * the next word, and how many arguments come before the command.
 */
const wrappers = {
    command: {},
    env: { options: ['-u', '--unset', '-C', '--chdir'] },
    exec: { options: ['-a'] },
    nice: { options: ['-n', '--adjustment'] },
    nohup: {},
    stdbuf: { options: ['-i', '-o', '-e', '--input', '--output', '--error'] },
    time: { options: ['-f', '--format', '-o', '--output'] },
    timeout: {
        options: ['-k', '--kill-after', '-s', '--signal'],
        arguments: 1,
    },
};

/** The words of a command from the program it runs on. */
function programWords(words, tool) {
    let rest = words;
    while (rest.length) {
        const [first, second = ''] = rest;
        const name = programName(first);
        if (Object.hasOwn(wrappers, name)) {
            const { options = [], arguments: count = 0 } = wrappers[name];
            let i = 1;
            for (; rest[i]?.startsWith('-') && rest[i] !== '--'; i++)
                if (options.includes(rest[i])) i++;
            if (rest[i] === '--') i++;
            rest = rest.slice(i + count);
        } else if (tool !== 'PowerShell') {
            if (!/^\w+(\[.*\])?\+?=/.test(first)) break;
            rest = rest.slice(1);
        } else if (first.startsWith('$') && /^\+?=$/.test(second)) {
            rest = rest.slice(2);
        } else {
            // `$out=npm run check`
            const assigned = /^\$[\w:]+\+?=(.*)$/.exec(first);
            if (!assigned) break;
            rest = [assigned[1], ...rest.slice(1)].filter(Boolean);
        }
    }
    return rest;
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

/**
 * The command text that a nested shell such as `bash -c` runs, and the tool
 * whose syntax it has, if this is one.
 */
function nestedCommand(program, args) {
    if (program === 'eval') return { text: args.join(' '), tool: 'Bash' };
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
    // Bash runs one string; the others run the rest of the line. For cmd,
    // PowerShell's syntax is the closer one: a backslash is no escape.
    return program === 'bash' || program === 'sh'
        ? { text: args[at + 1] ?? '', tool: 'Bash' }
        : { text: args.slice(at + 1).join(' '), tool: 'PowerShell' };
}

/** Whether one command of `words` runs every check. */
function runsFullCheck(words, tool) {
    const [first, ...args] = programWords(words, tool);
    if (!first) return false;
    const program = programName(first);
    const nested = nestedCommand(program, args);
    if (nested) return runsAnywhere(nested.text, nested.tool);
    if (program === 'npm') {
        const end = args.indexOf('--');
        const own = end < 0 ? args : args.slice(0, end);
        if (own.includes('--help') || own.includes('-h')) return false;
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
    return shellCommands(command, tool).some(({ words }) =>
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
