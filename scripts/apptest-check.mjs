// Fails when a test file that starts a browser, the app, a demo or a build does
// not end in .app.test.ts, and when one that does starts none of them, so that
// the name says which tests are slow and need the test build
// (docs/epics/28-check-levels/spec.md). Also fails on a file under tests/ that
// `npm test` runs but whose name does not end in .test.ts, and on a tracked file
// outside tests/ that `npm test` runs as a test.
// Usage: npm run apptest:check
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, matchesGlob, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const browserTestServer = 'the app (browser test server)';
const demo = 'a demo';

const quote = `['"\`]`;
const processCall = String.raw`\b(?:spawn|exec|execFile)(?:Sync)?\(\s*`;

// A process call that runs one of the package scripts through npm, or one of the
// commands of next: as one command line, or as a command and its arguments.
function commandRun(scripts, nextCommands) {
    const line = String.raw`(?:npm(?:\.cmd)? (?:run )?(?:${scripts})|(?:npx )?next (?:${nextCommands}))(?![\w:-])`;
    const list = String.raw`${quote}\s*,\s*\[\s*`;
    const npm = String.raw`npm(?:\.cmd)?${list}(?:${quote}run${quote}\s*,\s*)?${quote}(?:${scripts})${quote}`;
    const next = String.raw`(?:npx(?:\.cmd)?${list}${quote}next${quote}\s*,\s*|next(?:\.cmd)?${list})${quote}(?:${nextCommands})${quote}`;
    return `${processCall}${quote}(?:${line}|${npm}|${next})`;
}

const playwrightName = String.raw`['"](?:playwright|@playwright\/test)['"]`;

// What makes a test file an app test, matched against its text. A script or
// binary counts when a string ends in its name, and a command when a process
// call gets it, so a command line quoted as test data does not.
// Accepted limit: a Next binary path or command held in a variable is missed.
const starters = [
    {
        what: 'a browser (Playwright)',
        // Not `import type`, nor braces in which every name is a type.
        pattern: new RegExp(
            String.raw`^\s*import\s+(?!\s|type\b|\{(?:\s*type\s[^,{}]+,?)+\s*\}\s*from)[^;'"]*?\bfrom\s+${playwrightName}|(?<!typeof\s+)\bimport\(\s*${playwrightName}`,
            'mu',
        ),
    },
    { what: browserTestServer, pattern: /browser-test-server\.mjs['"]/u },
    {
        what: 'the app',
        pattern: new RegExp(
            [
                String.raw`(?:run-server|start-standalone|check-standalone)\.mjs['"]`,
                // Tests import from shot.mjs, so only spawning it counts.
                String.raw`${processCall}[^;]*?\bshot\.mjs['"]`,
                String.raw`next\/dist\/bin\/next['"]\s*,\s*['"](?:dev|start)['"]`,
                String.raw`^\s*import\s+next\s+from\s+['"]next['"]`,
                commandRun('dev|start', 'dev|start'),
            ].join('|'),
            'mu',
        ),
    },
    {
        what: demo,
        pattern: new RegExp(
            String.raw`demo-mode\.mjs['"]|${commandRun('demo', 'demo')}`,
            'u',
        ),
    },
    {
        what: 'a build',
        pattern: new RegExp(
            String.raw`next\/dist\/bin\/next['"]\s*,\s*['"]build['"]|${commandRun('build', 'build')}`,
            'u',
        ),
    },
];

// What a file names without starting it. Anything else the file starts still
// counts.
const notStarted = new Map([
    // Runs the server only to see it refuse bad settings.
    ['tests/browser-test-server.test.ts', browserTestServer],
    // Start a few lines of their own under the demo script's name; the first also
    // starts the demo itself, only to see it give way to another one.
    ['tests/demo-record.test.ts', demo],
    ['tests/shot-demo-start.test.ts', demo],
    ['tests/worktree-clean.test.ts', demo],
]);

// The files `npm test` runs without arguments: Node's default test patterns
// (kDefaultPattern in lib/internal/test_runner/utils.js), which leave out
// node_modules folders.
const defaultPattern =
    '**/{test,test/**/*,test-*,*[._-]test}.{js,mjs,cjs,ts,mts,cts}';
const runByNode = (path) =>
    !path.split('/').includes('node_modules') &&
    matchesGlob(path, defaultPattern);
const extensions = ['', '.ts', '.tsx', '.mts', '.cts', '.mjs', '.cjs', '.js'];

// The text of a file followed by the helpers it imports from among the files.
function withHelpers(path, files, seen = new Set()) {
    seen.add(path);
    let text = files.get(path);
    for (const [, specifier] of text.matchAll(
        /(?:\bfrom\s+|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/gu,
    )) {
        const target = posix.join(posix.dirname(path), specifier);
        const helper = extensions
            .map((extension) => target + extension)
            .find((candidate) => files.has(candidate));
        if (helper && !seen.has(helper))
            text += `\n${withHelpers(helper, files, seen)}`;
    }
    return text;
}

/** Whether the test file at `path` is an app test, which its name says. */
export const isAppTest = (/** @type {string} */ path) =>
    path.endsWith('.app.test.ts');

// files maps each path under tests/, with forward slashes, to its text.
export function findMisnamedAppTests(files) {
    const problems = [];
    for (const path of files.keys()) {
        // Every test file is named *.test.ts, so its name shows its kind.
        if (!path.endsWith('.test.ts')) {
            if (runByNode(path))
                problems.push(
                    `${path}: npm test runs it as a test, but its name does not end in .test.ts`,
                );
            continue;
        }
        const text = withHelpers(path, files);
        const started = starters.filter(
            ({ what, pattern }) =>
                pattern.test(text) && notStarted.get(path) !== what,
        );
        const named = isAppTest(path);
        if (started.length > 0 && !named)
            problems.push(
                `${path}: starts ${started.map(({ what }) => what).join(', ')} but does not end in .app.test.ts`,
            );
        else if (started.length === 0 && named)
            problems.push(
                `${path}: ends in .app.test.ts but starts no browser, app, demo or build`,
            );
    }
    return problems;
}

// The guard's own test quotes what the guard looks for.
const skipped = new Set(['tests/apptest-check.test.ts']);

export function scanTests(root) {
    const files = new Map();
    for (const entry of readdirSync(join(root, 'tests'), {
        recursive: true,
        withFileTypes: true,
    })) {
        if (
            !entry.isFile() ||
            !/\.(ts|tsx|mts|cts|mjs|cjs|js)$/u.test(entry.name)
        )
            continue;
        const file = join(entry.parentPath, entry.name);
        const path = relative(root, file).replaceAll('\\', '/');
        if (!skipped.has(path)) files.set(path, readFileSync(file, 'utf8'));
    }
    return findMisnamedAppTests(files).sort();
}

// The tracked files outside tests/ that `npm test` runs by their name.
export function scanOutsideTests(root) {
    return execFileSync('git', ['ls-files', '-z'], {
        cwd: root,
        encoding: 'utf8',
        windowsHide: true,
    })
        .split('\0')
        .filter(
            (path) =>
                !path.startsWith('tests/') &&
                runByNode(path) &&
                existsSync(join(root, path)),
        )
        .sort()
        .map(
            (path) =>
                `${path}: npm test runs it as a test, since its name matches Node's test patterns; rename it`,
        );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const problems = [...scanTests('.'), ...scanOutsideTests('.')];
    for (const problem of problems) console.error(problem);
    if (problems.length === 0)
        console.log(
            'Every app test, and only app tests, ends in .app.test.ts, and no file outside tests/ runs as a test.',
        );
    process.exit(problems.length === 0 ? 0 : 1);
}
