// Fails when a relative link in a tracked Markdown file names a file that does
// not exist, or a `#anchor` that no heading in its target has. Web addresses and
// code are ignored, and nothing is fetched. Usage: npm run links:check
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const FENCE = /^(`{3,}(?=[^`]*$)|~{3,})/u;
const QUOTE = /^(?: {0,3}> ?)+/u;
const LIST_ITEM = /^(\s*(?:[-*+]|\d{1,9}[.)])\s+)/u;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]+|$)/u;
const SETEXT = /^ {0,3}(?:=+|-+)\s*$/u;

// The text as blocks, each a run of lines that inline code and links may span:
// a paragraph, a list item, a heading or a table row. Front matter and code
// blocks are left out.
/** @param {string} text */
function blocks(text) {
    const lines = text.split(/\r?\n/u);
    /** @type {{ line: number, lines: string[], heading?: boolean }[]} */
    const found = [];
    /** @type {(typeof found)[number] | undefined} */
    let block;
    let fence = '';
    let listIndent = 0;
    let blank = true;
    let indentedCode = false;
    let start = 0;
    if (lines[0] === '---') start = lines.indexOf('---', 1) + 1;
    for (let index = start; index < lines.length; index += 1) {
        const line = (lines[index] ?? '').replace(QUOTE, '');
        const trimmed = line.trimStart();
        const indent = line.length - trimmed.length;
        if (fence) {
            if (trimmed.startsWith(fence) && /^[`~]+\s*$/u.test(trimmed))
                fence = '';
            continue;
        }
        if (trimmed === '') {
            block = undefined;
            blank = true;
            continue;
        }
        if ((blank || indentedCode) && indent >= listIndent + 4) {
            indentedCode = true;
            continue;
        }
        indentedCode = false;
        const opening = FENCE.exec(trimmed);
        if (opening) {
            fence = opening[1] ?? '';
            block = undefined;
            blank = false;
            continue;
        }
        const item = LIST_ITEM.exec(line);
        if (item) listIndent = item[1]?.length ?? 0;
        else if (blank && indent === 0) listIndent = 0;
        blank = false;
        const last = found.at(-1);
        if (SETEXT.test(line) && block && last === block) {
            block.heading = true;
            block = undefined;
            continue;
        }
        const heading = HEADING.test(line);
        if (!block || item || heading || trimmed.startsWith('|')) {
            block = { line: index + 1, lines: [], heading };
            found.push(block);
        }
        block.lines.push(line);
        if (heading) block = undefined;
    }
    return found;
}

// The block's text with inline code and comments blanked, keeping every
// position and line break.
/** @param {string} text */
function withoutCode(text) {
    return text.replaceAll(
        /<!--[\s\S]*?-->|(?<![`\\])(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/gu,
        (span) => span.replaceAll(/[^\n]/gu, ' '),
    );
}

// The anchor GitHub gives a heading, before numbering duplicates.
/** @param {string} heading */
function slug(heading) {
    /** @type {string[]} */
    const code = [];
    const text = heading
        // Code is kept as written, so it is set aside while the rest is read.
        .replaceAll(/(`+)([\s\S]*?)\1/gu, (_, __, content) => {
            code.push(content);
            return `\0${code.length - 1}\0`;
        })
        .replaceAll(/!\[[^\]]*\]\([^)]*\)/gu, '')
        .replaceAll(/\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])/gu, '$1')
        .replaceAll(/<[^>]*>/gu, '')
        .replaceAll(
            /(?<![\p{L}\p{N}_])(_+)(?=\S)(.*?\S)\1(?![\p{L}\p{N}_])/gu,
            '$2',
        )
        .replaceAll(/\0(\d+)\0/gu, (_, index) => code[Number(index)] ?? '');
    return text
        .trim()
        .toLowerCase()
        .replaceAll(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
        .replaceAll(' ', '-');
}

// The anchors of a Markdown file's headings, as GitHub names them.
/** @param {string} text */
export function headingAnchors(text) {
    /** @type {Map<string, number>} */
    const seen = new Map();
    for (const block of blocks(text)) {
        if (!block.heading) continue;
        const heading = block.lines
            .join(' ')
            .replace(HEADING, '')
            .replace(/(?:^|[ \t])#+\s*$/u, '');
        const base = slug(heading);
        let anchor = base;
        while (seen.has(anchor)) {
            const count = (seen.get(base) ?? 0) + 1;
            seen.set(base, count);
            anchor = `${base}-${count}`;
        }
        seen.set(anchor, 0);
    }
    return new Set(seen.keys());
}

// A link's destination: in angle brackets, or without spaces and with its
// parentheses in pairs. A title may follow.
const DESTINATION = String.raw`(<[^<>\n]*>|(?:\\.|[^\s()\\]|\((?:[^\s()]|\([^\s()]*\))*\))*)`;
const TITLE = String.raw`(?:\s+(?:"[^"]*"|'[^']*'|\([^()]*\)))?`;
const INLINE = new RegExp(
    String.raw`(?<=\]\(\s*)(?<!\\\]\(\s*)${DESTINATION}(?=${TITLE}\s*\))`,
    'gu',
);
const DEFINITION = new RegExp(
    String.raw`(?<=^ {0,3}\[(?!\^)[^\]\n]+\]:\s*)(<[^<>\n]*>|\S+)`,
    'gmu',
);

// Whether the `](` before `end` closes a bracket that is not escaped.
/**
 * @param {string} text
 * @param {number} end
 */
function opensLink(text, end) {
    let depth = 0;
    for (let i = text.lastIndexOf('](', end); i >= 0; i -= 1) {
        const escaped = text[i - 1] === '\\';
        if (escaped) continue;
        if (text[i] === ']') depth += 1;
        else if (text[i] === '[' && --depth === 0) return true;
    }
    return false;
}

// The links of a Markdown file in reading order, each with its line.
/** @param {string} text */
function links(text) {
    const found = [];
    for (const block of blocks(text)) {
        const masked = withoutCode(block.lines.join('\n'));
        const matches = [
            ...[...masked.matchAll(INLINE)].filter((match) =>
                opensLink(masked, match.index),
            ),
            ...masked.matchAll(DEFINITION),
        ];
        for (const match of matches)
            found.push({
                line:
                    block.line +
                    masked.slice(0, match.index).split('\n').length -
                    1,
                link: match[0].replace(/^<(.*)>$/u, '$1'),
            });
    }
    return found;
}

/** @param {string} text */
function decode(text) {
    try {
        return decodeURIComponent(text);
    } catch {
        return text;
    }
}

// Whether the path exists with this spelling, so that Windows finds what Linux
// would.
/**
 * @param {string} root
 * @param {string} path relative to the root, with forward slashes
 */
function exists(root, path) {
    let directory = root;
    for (const part of path.split('/')) {
        if (part === '' || part === '.') continue;
        if (part === '..') return false;
        if (!existsSync(directory) || !statSync(directory).isDirectory())
            return false;
        if (!readdirSync(directory).includes(part)) return false;
        directory = join(directory, part);
    }
    return true;
}

// Why the link in `file` is broken, if it is.
/**
 * @param {string} root
 * @param {string} file
 * @param {string} link
 * @param {(path: string) => Set<string>} anchorsOf
 */
function fault(root, file, link, anchorsOf) {
    if (/^(?:[a-z][a-z0-9+.-]+:|\/\/)/iu.test(link)) return undefined;
    const hash = link.indexOf('#');
    const address = hash < 0 ? link : link.slice(0, hash);
    const anchor = hash < 0 ? '' : decode(link.slice(hash + 1));
    let path = file;
    const named = decode(address.replace(/\?.*$/u, ''));
    if (named !== '')
        path = posix.normalize(
            named.startsWith('/')
                ? named.slice(1)
                : posix.join(dirname(file).replaceAll('\\', '/'), named),
        );
    if (!exists(root, path)) return 'no such file';
    if (anchor === '') return undefined;
    // GitHub shows a folder's README under the folder.
    if (statSync(join(root, path)).isDirectory())
        path = posix.join(path, 'README.md');
    if (extname(path).toLowerCase() !== '.md')
        return /^L\d+(?:-L\d+)?$/u.test(anchor) && exists(root, path)
            ? undefined
            : 'no such heading';
    return exists(root, path) && anchorsOf(path).has(anchor)
        ? undefined
        : 'no such heading';
}

/**
 * @param {string} root
 * @param {string[]} files Markdown files, relative to the root
 */
export function findBrokenLinks(root, files) {
    /** @type {Map<string, Set<string>>} */
    const anchors = new Map();
    const anchorsOf = (/** @type {string} */ path) => {
        const known =
            anchors.get(path) ??
            headingAnchors(readFileSync(join(root, path), 'utf8'));
        anchors.set(path, known);
        return known;
    };
    const problems = [];
    for (const file of files)
        for (const { line, link } of links(
            readFileSync(join(root, file), 'utf8'),
        )) {
            const why = fault(root, file, link, anchorsOf);
            if (why) problems.push(`${file}:${line}: ${link} (${why})`);
        }
    return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const files = execFileSync('git', ['ls-files', '-z', '--', '*.md'], {
        encoding: 'utf8',
        windowsHide: true,
    })
        .split('\0')
        // A file deleted but not yet staged is still listed.
        .filter((file) => file !== '' && existsSync(file));
    const problems = findBrokenLinks('.', files);
    for (const problem of problems) console.error(problem);
    if (problems.length === 0)
        console.log(`Every link in ${files.length} Markdown files works.`);
    process.exit(problems.length === 0 ? 0 : 1);
}
