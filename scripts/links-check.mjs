// Fails when a relative link in a tracked Markdown file names a file that does
// not exist or that Git ignores, or a `#anchor` that no heading in its target has. Web addresses and
// code are ignored, and nothing is fetched. Usage: npm run links:check
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const FENCE = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/u;
const FENCE_END = /^ {0,3}(`{3,}|~{3,}) *$/u;
const QUOTE = /^ {0,3}> ?/u;
const LIST_ITEM = /^ {0,3}(?:[-*+]|(\d{1,9})[.)])(?: +|$)/u;
const HEADING = /^ {0,3}#{1,6}(?: +|$)/u;
const SETEXT = /^ {0,3}(?:=+|-+) *$/u;
const RULE = /^ {0,3}([-*_])(?: *\1){2,} *$/u;
const INDENTED = /^ {4}/u;

/** @param {string} line */
function expandTabs(line) {
    let text = line;
    for (let at = text.indexOf('\t'); at >= 0; at = text.indexOf('\t'))
        text = `${text.slice(0, at)}${' '.repeat(4 - (at % 4))}${text.slice(at + 1)}`;
    return text;
}

// How much of `text` is the mark or indent of the block quote or list item that
// it goes on in, or undefined when it is outside that quote or item. A list item
// is given by the indent of its content.
/**
 * @param {'quote' | number} container
 * @param {string} text
 */
function continuation(container, text) {
    if (container === 'quote') return QUOTE.exec(text)?.[0].length;
    if (text.trim() === '') return text.length;
    return text.startsWith(' '.repeat(container)) ? container : undefined;
}

// The text as blocks, each a run of lines that inline code and links may span:
// a paragraph, a heading or a table row, without the marks of the quotes and
// list items around it. Front matter and code blocks are left out.
/** @param {string} text */
function blocks(text) {
    const lines = text.split(/\r?\n/u);
    /** @type {{ line: number, lines: string[], heading?: boolean }[]} */
    const found = [];
    // The paragraph or table row that the next line may go on with.
    /** @type {(typeof found)[number] | undefined} */
    let block;
    // The open quotes and list items, from the outside in.
    /** @type {('quote' | number)[]} */
    let containers = [];
    let fence = '';
    let start = 0;
    if (lines[0] === '---') start = lines.indexOf('---', 1) + 1;
    for (let index = start; index < lines.length; index += 1) {
        let rest = expandTabs(lines[index] ?? '');
        let depth = 0;
        for (const container of containers) {
            const length = continuation(container, rest);
            if (length === undefined) break;
            rest = rest.slice(length);
            depth += 1;
        }
        // A fence ends with the quote or list item it is in, closed or not.
        if (fence && depth === containers.length) {
            if (FENCE_END.exec(rest)?.[1]?.startsWith(fence)) fence = '';
            continue;
        }
        fence = '';

        // Outside the last quote or item, unless this line turns out to go on
        // with the paragraph there, which needs no marks.
        let outside = depth < containers.length;
        const leave = () => {
            if (outside) containers = containers.slice(0, depth);
            outside = false;
            block = undefined;
        };
        const underlines = () => block && !outside && SETEXT.test(rest);
        while (!INDENTED.test(rest) && !underlines() && !RULE.test(rest)) {
            const quote = QUOTE.exec(rest);
            const item = LIST_ITEM.exec(rest);
            if (quote) {
                leave();
                containers.push('quote');
                rest = rest.slice(quote[0].length);
                continue;
            }
            if (!item) break;
            const [mark, number] = item;
            const content = rest.slice(mark.length);
            // Only such an item can come right after a line of text.
            if (
                block &&
                !outside &&
                (content === '' ||
                    (number !== undefined && Number(number) !== 1))
            )
                break;
            leave();
            // Five spaces or more are one, and then indented code.
            const width = mark.trimEnd().length;
            const indent =
                content === '' || mark.length - width > 4
                    ? width + 1
                    : mark.length;
            containers.push(indent);
            rest = rest.slice(indent);
        }

        if (rest.trim() === '') {
            leave();
            continue;
        }
        if (INDENTED.test(rest) && !block) {
            leave();
            continue;
        }
        const opening = FENCE.exec(rest);
        if (opening) {
            leave();
            fence = opening[1] ?? '';
            continue;
        }
        if (block && underlines()) {
            block.heading = true;
            block = undefined;
            continue;
        }
        if (RULE.test(rest)) {
            leave();
            continue;
        }
        const heading = HEADING.test(rest);
        if (!block || heading || rest.trimStart().startsWith('|')) {
            leave();
            block = { line: index + 1, lines: [], heading };
            found.push(block);
        }
        block.lines.push(rest);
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

// The files that Git tracks or would add, relative to `root`. An ignored file is
// left out, because only this checkout has it.
/** @param {string} root */
export function repositoryFiles(root) {
    const list = execFileSync(
        'git',
        ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
        {
            cwd: root,
            encoding: 'utf8',
            maxBuffer: 64 * 1024 * 1024,
            windowsHide: true,
        },
    );
    // A file deleted but not yet staged is still listed.
    return list
        .split('\0')
        .filter((file) => file !== '' && existsSync(join(root, file)));
}

// Every folder that holds one of the files, the root itself as `.`.
/** @param {string[]} files */
function foldersOf(files) {
    const folders = new Set(['.']);
    for (const file of files)
        for (
            let folder = posix.dirname(file);
            !folders.has(folder);
            folder = posix.dirname(folder)
        )
            folders.add(folder);
    return folders;
}

// Why the link in `file` is broken, if it is.
/**
 * @param {{ files: Set<string>, folders: Set<string> }} known
 * @param {string} file
 * @param {string} link
 * @param {(path: string) => Set<string>} anchorsOf
 */
function fault({ files, folders }, file, link, anchorsOf) {
    if (/^(?:[a-z][a-z0-9+.-]+:|\/\/)/iu.test(link)) return undefined;
    const hash = link.indexOf('#');
    const address = hash < 0 ? link : link.slice(0, hash);
    const anchor = hash < 0 ? '' : decode(link.slice(hash + 1));
    let path = file;
    const named = decode(address.replace(/\?.*$/u, ''));
    if (named !== '')
        path = posix
            .normalize(
                named.startsWith('/')
                    ? named.slice(1)
                    : posix.join(dirname(file).replaceAll('\\', '/'), named),
            )
            .replace(/\/$/u, '');
    if (!files.has(path) && !folders.has(path)) return 'no such file';
    if (anchor === '') return undefined;
    // GitHub shows a folder's README under the folder.
    if (folders.has(path)) path = posix.join(path, 'README.md');
    if (extname(path).toLowerCase() !== '.md')
        return /^L\d+(?:-L\d+)?$/u.test(anchor) && files.has(path)
            ? undefined
            : 'no such heading';
    return files.has(path) && anchorsOf(path).has(anchor)
        ? undefined
        : 'no such heading';
}

/** @param {string} file */
const isMarkdown = (file) => file.endsWith('.md');

/**
 * @param {string} root
 * @param {string[]} files every file a link may name, relative to the root; the
 *   Markdown files among them are checked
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
    const known = { files: new Set(files), folders: foldersOf(files) };
    const problems = [];
    for (const file of files.filter(isMarkdown))
        for (const { line, link } of links(
            readFileSync(join(root, file), 'utf8'),
        )) {
            const why = fault(known, file, link, anchorsOf);
            if (why) problems.push(`${file}:${line}: ${link} (${why})`);
        }
    return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const files = repositoryFiles('.');
    const problems = findBrokenLinks('.', files);
    for (const problem of problems) console.error(problem);
    if (problems.length === 0)
        console.log(
            `Every link in ${files.filter(isMarkdown).length} Markdown files works.`,
        );
    process.exit(problems.length === 0 ? 0 : 1);
}
