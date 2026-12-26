// Fails when a lint disable comment in a tracked file that Oxlint checks names
// no rule: such a comment switches off every rule, so no lint rule can report
// it. Usage: npm run disables:check
import ts from '@typescript/typescript6';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptKinds = {
    '.js': ts.ScriptKind.JSX,
    '.mjs': ts.ScriptKind.JSX,
    '.cjs': ts.ScriptKind.JSX,
    '.jsx': ts.ScriptKind.JSX,
    '.ts': ts.ScriptKind.TS,
    '.mts': ts.ScriptKind.TS,
    '.cts': ts.ScriptKind.TS,
    '.tsx': ts.ScriptKind.TSX,
};
// Oxlint checks only the script parts of these.
const SCRIPT_ELEMENT = /(?<=<script\b[^>]*>)[\s\S]*?(?=<\/script>)/gu;
const FRONT_MATTER = /(?<=^\uFEFF?---)[\s\S]*?(?=^---)/mu;
const scriptParts = {
    '.vue': [SCRIPT_ELEMENT],
    '.svelte': [SCRIPT_ELEMENT],
    '.astro': [FRONT_MATTER, SCRIPT_ELEMENT],
};

// How Oxlint reads a comment: the directive, then rule names split by commas
// and spaces, up to a description after `--` or after a `-` between spaces.
const DISABLE =
    /^\p{White_Space}*((?:oxlint|eslint)-disable(?:-next-line|-line)?)(?=\p{White_Space}|$)/u;
const DESCRIPTION = /--|(?<=\p{White_Space})-(?=\p{White_Space})/u;
const NO_NAMES = /^[\p{White_Space},]*$/u;

/** @param {string} path */
export function isLinted(path) {
    const extension = extname(path);
    return extension in scriptKinds || extension in scriptParts;
}

// The comments of JavaScript or TypeScript source. A parser finds them, so that
// text in strings, templates, regular expressions and JSX is not taken for one.
/**
 * @param {string} text
 * @param {ts.ScriptKind} kind
 */
function comments(text, kind) {
    const source = ts.createSourceFile(
        'source',
        text,
        ts.ScriptTarget.Latest,
        true,
        kind,
    );
    /** @type {Map<number, ts.CommentRange>} */
    const found = new Map();
    /** @type {ts.Node[]} */
    const jsxTexts = [];
    const visit = (/** @type {ts.Node} */ node) => {
        // A documentation comment has nodes of its own, inside the comment.
        if (ts.isJSDoc(node)) return;
        if (ts.isJsxText(node)) jsxTexts.push(node);
        const children = node.getChildren(source);
        if (children.length > 0) return children.forEach(visit);
        for (const range of [
            ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
            ...(ts.getTrailingCommentRanges(text, node.end) ?? []),
        ])
            found.set(range.pos, range);
    };
    visit(source);
    return [...found.values()]
        .filter(
            ({ pos }) =>
                !jsxTexts.some((node) => pos >= node.pos && pos < node.end),
        )
        .sort((a, b) => a.pos - b.pos)
        .map((range) => ({
            start: range.pos,
            value: text.slice(
                range.pos + 2,
                range.kind === ts.SyntaxKind.MultiLineCommentTrivia
                    ? range.end - 2
                    : range.end,
            ),
        }));
}

// The parts of a file that hold code, each with where it starts.
/**
 * @param {string} path
 * @param {string} text
 */
function codeParts(path, text) {
    const extension = extname(path);
    const kind = scriptKinds[extension];
    if (kind !== undefined) return [{ start: 0, code: text, kind }];
    return (scriptParts[extension] ?? []).flatMap((pattern) =>
        [...text.matchAll(new RegExp(pattern.source, 'gmu'))].map((match) => ({
            start: match.index,
            code: match[0],
            kind: ts.ScriptKind.TS,
        })),
    );
}

/**
 * @param {string} path
 * @param {string} text
 */
export function findBareDisables(path, text) {
    const problems = [];
    for (const part of codeParts(path, text))
        for (const { start, value } of comments(part.code, part.kind)) {
            const directive = DISABLE.exec(value);
            if (!directive) continue;
            const names = value
                .slice(directive[0].length)
                .split(DESCRIPTION)[0];
            if (!NO_NAMES.test(names ?? '')) continue;
            const line = text.slice(0, part.start + start).split('\n').length;
            problems.push(
                `${path}:${line}: ${directive[1]} names no rule; name the rules it disables`,
            );
        }
    return problems;
}

/**
 * @param {string} root
 * @param {string[]} files relative to the root
 */
export function scanFiles(root, files) {
    return files.flatMap((file) =>
        findBareDisables(file, readFileSync(join(root, file), 'utf8')),
    );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const files = execFileSync('git', ['ls-files', '-z'], {
        encoding: 'utf8',
        windowsHide: true,
    })
        .split('\0')
        // A file deleted but not yet staged is still listed.
        .filter((file) => isLinted(file) && existsSync(file));
    const problems = scanFiles('.', files);
    for (const problem of problems) console.error(problem);
    if (problems.length === 0)
        console.log(
            `Every lint disable comment in ${files.length} files names its rules.`,
        );
    process.exit(problems.length === 0 ? 0 : 1);
}
