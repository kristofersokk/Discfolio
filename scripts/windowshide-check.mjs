// Fails when a child-process call in scripts/ or tests/ lacks
// `windowsHide: true`, which docs/conventions/workflow.md requires so that no console
// windows open on Windows. Usage: npm run windowshide:check
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const names = ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'fork'];
// A call is `name(` not preceded by `.` (so `orm.em.fork()` is ignored) or
// an identifier character. `promisify(execFile)` wraps without options, so it
// counts as a call that cannot pass `windowsHide`.
const callPattern = new RegExp(`(?<![.\\w])(${names.join('|')})\\s*\\(`, 'gu');
const wrapPattern = new RegExp(
    `promisify\\(\\s*(${names.join('|')})\\s*\\)`,
    'gu',
);

function lineOf(text, index) {
    return text.slice(0, index).split('\n').length;
}

// The text of the call's argument list, up to the matching parenthesis.
function argumentsFrom(text, open) {
    let depth = 0;
    for (let i = open; i < text.length; i += 1) {
        if (text[i] === '(') depth += 1;
        else if (text[i] === ')' && --depth === 0)
            return text.slice(open, i + 1);
    }
    return text.slice(open);
}

export function findMissingWindowsHide(path, text) {
    const problems = [];
    for (const match of text.matchAll(callPattern)) {
        const open = match.index + match[0].length - 1;
        if (/windowsHide:\s*true/u.test(argumentsFrom(text, open))) continue;
        problems.push(
            `${path}:${lineOf(text, match.index)}: ${match[1]} without windowsHide: true`,
        );
    }
    for (const match of text.matchAll(wrapPattern))
        problems.push(
            `${path}:${lineOf(text, match.index)}: promisify(${match[1]}) cannot pass windowsHide: true; call ${match[1]} directly`,
        );
    return problems.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

function sourceFiles(directory) {
    const files = [];
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
            if (entry.name !== 'node_modules') files.push(...sourceFiles(path));
        } else if (
            /\.(mjs|js|ts|tsx)$/u.test(entry.name) &&
            // This check and its test quote the calls they look for.
            !/^windowshide-check(\.test\.ts|\.mjs)$/u.test(entry.name)
        ) {
            files.push(path);
        }
    }
    return files;
}

export function scanDirectories(root, directories) {
    const problems = [];
    for (const directory of directories)
        for (const file of sourceFiles(join(root, directory)))
            problems.push(
                ...findMissingWindowsHide(
                    relative(root, file).replaceAll('\\', '/'),
                    readFileSync(file, 'utf8'),
                ),
            );
    return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const problems = scanDirectories('.', ['scripts', 'tests']);
    for (const problem of problems) console.error(problem);
    if (problems.length === 0)
        console.log('Every child process call passes windowsHide: true.');
    process.exit(problems.length === 0 ? 0 : 1);
}
