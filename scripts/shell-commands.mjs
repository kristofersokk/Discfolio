// Splits the command text of an agent's shell call into the commands it runs,
// for the PreToolUse guards. It reads Bash and PowerShell syntax: quotes,
// escapes, comments, heredocs and here-strings, redirections, and commands
// inside `$(...)`, parentheses and blocks. See "Agent shells" in
// docs/development.md.

/**
 * A subshell's folder changes end with it, so each has a scope of its own,
 * whose `parent` is the scope around it. Bash also runs a piped group such as
 * `{ …; } | tail`, and a list that `&` puts in the background, in a subshell.
 * @typedef {{ parent?: Scope }} Scope
 */

/**
 * One command: its words without quotes and redirections. A nested command
 * is listed on its own, and leaves `$()` or `()` in the word that held it.
 * @typedef {{ words: string[], scope: Scope }} ShellCommand
 */

/** Bash words that may stand before a command and are not part of it. */
const reservedWords = new Set([
    '{',
    '}',
    '!',
    'if',
    'then',
    'elif',
    'else',
    'while',
    'until',
    'do',
]);

/**
 * The commands in `text`, in the order they run. `tool` is the tool that runs
 * it: PowerShell, or else Bash.
 * @param {string} text
 * @param {string} [tool]
 * @param {Scope} [outer]
 * @returns {ShellCommand[]}
 */
export function shellCommands(text, tool = 'Bash', outer = {}) {
    const powershell = tool === 'PowerShell';
    const escape = powershell ? '`' : '\\';
    const source = text.replace(/\r\n/g, '\n');
    /** @type {ShellCommand[]} */
    const commands = [];
    /** Heredocs whose bodies start at the next line. */
    const heredocs = [];
    let at = 0;

    /** Reads what the sticky `pattern` matches here, if anything. */
    const take = (pattern) => {
        pattern.lastIndex = at;
        const found = pattern.exec(source);
        if (found) at = pattern.lastIndex;
        return found;
    };

    /** Reads to the end of a single-quoted string. */
    function singleQuoted() {
        const [quoted] = take(powershell ? /(?:[^']|'')*/y : /[^']*/y);
        at++;
        return quoted.replaceAll("''", "'");
    }

    /** Reads to the end of a double-quoted string. */
    function doubleQuoted(scope) {
        let value = '';
        while (at < source.length) {
            const c = source[at];
            const next = source[at + 1] ?? '';
            if (c === '"') {
                at++;
                if (!powershell || next !== '"') break;
                at++;
                value += '"';
            } else if (c === escape) {
                at += 2;
                // Bash keeps a backslash that escapes nothing.
                if (!powershell && !/[$`"\\\n]/.test(next)) value += c;
                if (next !== '\n') value += next;
            } else {
                const nested = substitution(scope);
                if (nested === undefined) at++;
                value += nested ?? c;
            }
        }
        return value;
    }

    /** Reads `((...))`, which holds a calculation and no commands. */
    function arithmetic() {
        if (powershell || !source.startsWith('((', at)) return false;
        let depth = 0;
        for (let i = at; i < source.length; i++) {
            if (source[i] === '(') depth++;
            else if (source[i] === ')' && --depth === 0) {
                if (source[i - 1] !== ')') return false;
                at = i + 1;
                return true;
            }
        }
        return false;
    }

    /** Reads `$(...)`, backticks or `${...}` and returns a stand-in for it. */
    function substitution(scope) {
        const variable = take(/\$\{[^{}'"\\]*\}/y);
        if (variable) return variable[0];
        if (source.startsWith('$(', at)) {
            at++;
            if (!arithmetic()) {
                at++;
                list(powershell ? scope : { parent: scope }, true);
            }
            return '$()';
        }
        const backticks = powershell
            ? undefined
            : take(/`((?:[^`\\]|\\[^])*)`?/y);
        if (!backticks) return undefined;
        const inner = backticks[1].replace(/\\([`\\$])/g, '$1');
        commands.push(...shellCommands(inner, tool, { parent: scope }));
        return '$()';
    }

    /** Skips the bodies of the heredocs that the line before started. */
    function skipHeredocs() {
        for (const { delimiter, tabs } of heredocs.splice(0)) {
            while (at < source.length) {
                const [line] = take(/[^\n]*/y);
                at++;
                if ((tabs ? line.replace(/^\t+/, '') : line) === delimiter)
                    break;
            }
        }
    }

    /** Reads commands to the end of the text, or of the parentheses. */
    function list(scope, nested) {
        let words = [];
        let word = '';
        /** Whether a word has begun; `''` is an empty one. */
        let started = false;
        let quoted = false;
        /** Whether the next word is the target of a redirection. */
        let target = false;
        /** The here-string or ANSI-C string just read, if any. */
        let text;
        /** Where the commands joined by `&&`, `||` and `|` start. */
        let listStart = commands.length;
        /** Where each open `{` or `do` starts, and the list around it. */
        const groups = [];
        /** Where the group that was just closed starts, if one was. */
        let closed;
        /** Whether a `( … )` of Bash was closed since the last operator. */
        let subshellClosed = false;
        const closeGroup = () => {
            closed = groups.pop();
            if (closed) listStart = closed.listStart;
        };
        /** Gives the commands from `start` on a subshell of their own. */
        const inSubshell = (start) => {
            const own = { parent: scope };
            for (const command of commands.slice(start)) {
                if (command.scope === scope) command.scope = own;
                let inner = command.scope;
                while (inner !== own && inner.parent && inner.parent !== scope)
                    inner = inner.parent;
                if (inner !== own && inner.parent) inner.parent = own;
            }
        };
        const add = (value, isQuoted = false) => {
            word += value;
            started = true;
            quoted ||= isQuoted;
        };
        const dropWord = () => {
            word = '';
            started = false;
            quoted = false;
        };
        const endWord = () => {
            if (!started) return;
            const reserved =
                !powershell &&
                !quoted &&
                words.length === 0 &&
                reservedWords.has(word);
            if (target) target = false;
            else if (!reserved) {
                closed = undefined;
                if (!powershell && !quoted && !words.length && word === 'done')
                    closeGroup();
                words.push(word);
            } else if (word === '}') closeGroup();
            else if (word === '{' || word === 'do') {
                groups.push({ start: commands.length, listStart });
                listStart = commands.length;
            }
            dropWord();
        };
        const endCommand = () => {
            endWord();
            target = false;
            if (words.length) commands.push({ words, scope });
            words = [];
        };
        /** Reads `>`, `2>&1`, `<<EOF` and the like, but not the target. */
        const redirection = () => {
            const found = take(
                powershell ? />>?&?/y : /&>>?|<<<|<<-?|<>|[<>]&|>\||>>|[<>]/y,
            );
            if (!found) return false;
            const stream = powershell ? /^[\d*]$/ : /^\d+$/;
            if (started && !quoted && stream.test(word)) dropWord();
            else endWord();
            if (/^<<-?$/.test(found[0])) {
                const delimiter = take(
                    /[ \t]*((?:\\[^]|'[^'\n]*'|"[^"\n]*"|[^\s;&|<>()'"\\])+)/y,
                );
                if (delimiter)
                    heredocs.push({
                        delimiter: delimiter[1].replace(/['"\\]/g, ''),
                        tabs: found[0] === '<<-',
                    });
            } else target = true;
            return true;
        };
        /** Reads parentheses: a subshell, an array or an expression. */
        const parentheses = () => {
            if (arithmetic()) return add('()');
            at++;
            if (powershell) {
                list(scope, true);
                return add('()');
            }
            const inner = { parent: scope };
            if (started && !quoted && word.endsWith('=')) {
                // An array's words are not a command.
                const first = commands.length;
                list(inner, true);
                const found = commands.splice(first);
                commands.push(...found.filter((one) => one.scope !== inner));
                return add('()');
            }
            endCommand();
            list(inner, true);
            subshellClosed = true;
        };

        while (at < source.length) {
            const c = source[at];
            if (c === ' ' || c === '\t') {
                at++;
                endWord();
            } else if (c === '\n') {
                at++;
                // A line may end in `&&`, and the list then goes on.
                const ends =
                    started || words.length > 0 || closed || subshellClosed;
                subshellClosed = false;
                endCommand();
                if (ends) listStart = commands.length;
                skipHeredocs();
            } else if (c === escape) {
                const next = source[at + 1] ?? '';
                at += 2;
                if (next !== '\n') add(next, true);
                else if (powershell) endWord();
            } else if (c === '#' && !started) {
                take(/[^\n]*/y);
            } else if (powershell && source.startsWith('<#', at)) {
                take(/<#[^]*?(?:#>|$)/y);
            } else if (
                powershell &&
                (text = take(/@(["'])[ \t]*(?=\n)([^]*?)(?:\n\1@|$)/y))
            ) {
                add(text[2].slice(1), true);
            } else if (
                !powershell &&
                (text = take(/\$'((?:[^'\\]|\\[^])*)'?/y))
            ) {
                add(text[1], true);
            } else if (c === "'") {
                at++;
                add(singleQuoted(), true);
            } else if (c === '"') {
                at++;
                add(doubleQuoted(scope), true);
            } else if (!powershell && take(/[<>]\(/y)) {
                list({ parent: scope }, true);
                add('()');
            } else if (redirection()) {
                continue;
            } else if ((text = take(/&&|\|\||\|&|[;&|]/y))) {
                endCommand();
                const [operator] = text;
                if (powershell) continue;
                if (operator === '&') inSubshell(listStart);
                else if (closed && /^\|&?$/.test(operator))
                    inSubshell(closed.start);
                closed = undefined;
                subshellClosed = false;
                if (operator === '&' || operator === ';')
                    listStart = commands.length;
            } else if (c === '(') {
                parentheses();
            } else if (c === ')') {
                at++;
                endCommand();
                if (nested) return;
            } else if (powershell && (c === '{' || c === '}')) {
                at++;
                endCommand();
            } else {
                const nestedText = substitution(scope);
                if (nestedText === undefined) at++;
                add(nestedText ?? c);
            }
        }
        endCommand();
    }

    list(outer, false);
    return commands;
}

/**
 * The file name of a program, without folder or Windows extension.
 * @param {string} word
 */
export const programName = (word) =>
    (word.split(/[\\/]/).pop() ?? '')
        .toLowerCase()
        .replace(/\.(exe|cmd|bat|ps1)$/, '');

/**
 * Programs that run the command in their arguments: the options that take a
 * value, and how many arguments come before the command.
 * @type {Record<string, { options?: string[], arguments?: number }>}
 */
const wrappers = {
    builtin: {},
    command: {},
    env: {
        options: ['-u', '--unset', '-C', '--chdir', '-S', '--split-string'],
    },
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

/**
 * The option in `word` that takes a value, if any, and the value when it is in
 * the same word: `-u X`, `-uX`, `-iu X`, `--unset X` or `--unset=X`.
 * @param {string} word
 * @param {string[]} options
 */
function optionWithValue(word, options) {
    if (word.startsWith('--')) {
        const [option, ...value] = word.split('=');
        if (!options.includes(option)) return undefined;
        return { option, value: value.length ? value.join('=') : undefined };
    }
    for (let i = 1; i < word.length; i++) {
        const option = `-${word[i]}`;
        if (options.includes(option))
            return { option, value: word.slice(i + 1) || undefined };
    }
    return undefined;
}

/**
 * The words of a command from the program it runs on, without assignments and
 * wrappers such as `env X=1`; the folders that `env -C` moves it to first; and
 * the environment variables that the assignments set for it.
 * @param {string[]} words
 * @param {string} [tool]
 */
export function withoutPrefixes(words, tool = 'Bash') {
    let rest = words;
    /** @type {string[]} */
    const folders = [];
    /** @type {Map<string, string>} */
    const variables = new Map();
    /** @param {string} word */
    const assign = (word) => {
        const [, name, value] = /^(\w+)=([^]*)$/.exec(word) ?? [];
        if (name) variables.set(name, value ?? '');
    };
    while (rest.length) {
        const [first, second = ''] = rest;
        const name = programName(first);
        if (Object.hasOwn(wrappers, name)) {
            const { options = [], arguments: count = 0 } = wrappers[name];
            let i = 1;
            /** The words that `env -S` splits its value into. */
            let split;
            for (; rest[i]?.startsWith('-') && rest[i] !== '--'; i++) {
                const found = optionWithValue(rest[i], options);
                if (!found) continue;
                const value = found.value ?? rest[++i] ?? '';
                if (name !== 'env') continue;
                if (/^(-C|--chdir)$/.test(found.option))
                    folders.push(value || '.');
                if (/^(-S|--split-string)$/.test(found.option)) {
                    split = shellCommands(value)[0]?.words ?? [];
                    i++;
                    break;
                }
            }
            if (split) {
                // They may start with more options of `env`.
                rest = [first, ...split, ...rest.slice(i)];
                continue;
            }
            if (rest[i] === '--') i++;
            // `env` takes assignments itself, whichever shell runs it.
            if (name === 'env')
                for (; /^\w+=/.test(rest[i] ?? ''); i++) assign(rest[i]);
            rest = rest.slice(i + count);
        } else if (tool !== 'PowerShell') {
            if (!/^\w+(\[.*\])?\+?=/.test(first)) break;
            assign(first);
            rest = rest.slice(1);
        } else if (first.startsWith('$') && /^\+?=$/.test(second)) {
            rest = rest.slice(2);
        } else {
            // `$out=git status`
            const assigned = /^\$[\w:]+\+?=(.*)$/.exec(first);
            if (!assigned) break;
            rest = [assigned[1], ...rest.slice(1)].filter(Boolean);
        }
    }
    return { words: rest, folders, variables };
}

/**
 * Where the `-c` of a Bash command line is, or -1. Options after the name of a
 * script are the script's own.
 * @param {string[]} args
 */
function bashCommandOption(args) {
    for (let i = 0; i < args.length; i++) {
        if (/^-[a-z]*c$/.test(args[i])) return i;
        if (/^(?:[-+][a-z]*o|--rcfile|--init-file)$/i.test(args[i])) i++;
        else if (!/^(?:[-+]\w|--\w)/.test(args[i])) return -1;
    }
    return -1;
}

/**
 * The command text that a shell such as `bash -c` runs, the tool whose syntax
 * it has, and the folder it starts in when an option names one, if `words`
 * start a shell. `eval` runs it in the current shell.
 * @param {string[]} words
 * @returns {{ text: string, tool: string, sameShell: boolean, folder?: string } | undefined}
 */
export function nestedCommand([first, ...args]) {
    const program = programName(first);
    if (program === 'eval')
        return { text: args.join(' '), tool: 'Bash', sameShell: true };
    if (program === 'bash' || program === 'sh') {
        const at = bashCommandOption(args);
        if (at < 0) return undefined;
        return { text: args[at + 1] ?? '', tool: 'Bash', sameShell: false };
    }
    const powershell = program === 'pwsh' || program === 'powershell';
    if (!powershell && program !== 'cmd') return undefined;
    // What follows PowerShell's `-File` is the script's own.
    const at = args.findIndex((arg) =>
        (powershell ? /^-(c|command|f|file)$/i : /^\/{1,2}c$/i).test(arg),
    );
    if (at < 0 || /^-f/i.test(args[at])) return undefined;
    const folder = powershell
        ? args.findIndex((arg) => /^-(wd|workingdirectory)$/i.test(arg))
        : -1;
    // Bash runs one string; these run the rest of the line. For cmd,
    // PowerShell's syntax is the closer one: a backslash is no escape.
    return {
        text: args.slice(at + 1).join(' '),
        tool: 'PowerShell',
        sameShell: false,
        folder: folder >= 0 && folder < at ? args[folder + 1] : undefined,
    };
}
