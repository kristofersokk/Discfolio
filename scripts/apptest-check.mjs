// Fails when a test file that starts a browser, the app, a demo or a build does
// not end in .app.test.ts, and when one that does starts none of them, so that
// the name says which tests are slow (docs/epics/28-check-levels/spec.md).
// Usage: npm run apptest:check
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const browserTestServer = 'the app (browser test server)';

// What makes a test file an app test, matched against its text. A script or
// binary counts when a string ends in its name, so a command line quoted as
// test data does not.
const starters = [
    {
        what: 'a browser (Playwright)',
        pattern:
            /^\s*import\s+(?!type\b)[^;]*?from\s+['"]playwright['"]|\bimport\(\s*['"]playwright['"]/mu,
    },
    { what: browserTestServer, pattern: /browser-test-server\.mjs['"]/u },
    {
        what: 'the app',
        pattern:
            /(?:run-server|start-standalone)\.mjs['"]|next\/dist\/bin\/next['"]\s*,\s*['"](?:dev|start)['"]|^\s*import\s+next\s+from\s+['"]next['"]/mu,
    },
    { what: 'a demo', pattern: /demo-mode\.mjs['"]/u },
    {
        what: 'a build',
        pattern:
            /next\/dist\/bin\/next['"]\s*,\s*['"]build['"]|['"`](?:npm run build|(?:npx )?next build)\b/u,
    },
];

// Runs the server only to see it refuse bad settings, so it never starts the
// app. Anything else this file starts still counts.
const refusalOnly = new Map([
    ['tests/browser-test-server.test.ts', browserTestServer],
]);

const testFile = /\.test\.(ts|tsx|mjs|js)$/u;
const extensions = ['', '.ts', '.tsx', '.mjs', '.js'];

// The text of a file followed by the helpers it imports from among the files.
function withHelpers(path, files, seen = new Set()) {
    seen.add(path);
    let text = files.get(path);
    for (const [, specifier] of text.matchAll(
        /(?:\bfrom\s+|\bimport\(\s*)['"](\.{1,2}\/[^'"]+)['"]/gu,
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

// files maps each path under tests/, with forward slashes, to its text.
export function findMisnamedAppTests(files) {
    const problems = [];
    for (const path of files.keys()) {
        if (!testFile.test(path)) continue;
        const text = withHelpers(path, files);
        const started = starters.filter(
            ({ what, pattern }) =>
                pattern.test(text) && refusalOnly.get(path) !== what,
        );
        const named = path.endsWith('.app.test.ts');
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
        if (!entry.isFile() || !/\.(ts|tsx|mjs|js)$/u.test(entry.name))
            continue;
        const file = join(entry.parentPath, entry.name);
        const path = relative(root, file).replaceAll('\\', '/');
        if (!skipped.has(path)) files.set(path, readFileSync(file, 'utf8'));
    }
    return findMisnamedAppTests(files).sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const problems = scanTests('.');
    for (const problem of problems) console.error(problem);
    if (problems.length === 0)
        console.log(
            'Every app test, and only app tests, ends in .app.test.ts.',
        );
    process.exit(problems.length === 0 ? 0 : 1);
}
