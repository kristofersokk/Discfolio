// Splits the command text of an agent's shell call into the commands it runs,
// for the PreToolUse guards. It reads Bash and PowerShell syntax: quotes,
// escapes, comments, heredocs and here-strings, redirections, and commands
// inside `$(...)`, parentheses and blocks. See "Agent shells" in
// docs/development.md.

/**
 * A subshell's folder changes end with it, so each has a scope of its own,
 * whose `parent` is the scope around it.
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
            else if (!reserved) words.push(word);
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
            return list(inner, true);
        };

        while (at < source.length) {
            const c = source[at];
            if (c === ' ' || c === '\t') {
                at++;
                endWord();
            } else if (c === '\n') {
                at++;
                endCommand();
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
            } else if (c === ';' || c === '&' || c === '|') {
                at++;
                endCommand();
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
