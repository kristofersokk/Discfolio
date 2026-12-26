import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { findBareDisables, isLinted, scanFiles } = (await import(
    new URL('../scripts/disable-comments-check.mjs', import.meta.url).href
)) as typeof import('../scripts/disable-comments-check.mjs');

const code = 'debugger;';

// Comments that switch every rule off for the `debugger` beside them.
const bare = [
    `// oxlint-disable-next-line\n${code}`,
    `// eslint-disable-next-line\n${code}`,
    `${code} // oxlint-disable-line`,
    `${code} /* eslint-disable-line */`,
    `// oxlint-disable\n${code}`,
    `/* oxlint-disable */\n${code}`,
    `/* eslint-disable */\n${code}`,
    `//oxlint-disable\n${code}`,
    `/*\n  oxlint-disable\n*/\n${code}`,
    `/* oxlint-disable-next-line\n*/\n${code}`,
    `/* oxlint-disable -- generated */\n${code}`,
    `// oxlint-disable-next-line -- generated\n${code}`,
    `/* oxlint-disable --generated */\n${code}`,
    `/* oxlint-disable - generated */\n${code}`,
    `/* oxlint-disable , -- generated */\n${code}`,
    `#!/usr/bin/env node\n/* oxlint-disable */\n${code}`,
];

// Comments and strings that Oxlint does not read as switching every rule off.
const harmless = [
    `// oxlint-disable-next-line no-debugger\n${code}`,
    `/* oxlint-disable no-debugger -- generated */\n${code}`,
    `/* eslint-disable\n   no-debugger */\n${code}`,
    `${code} // oxlint-disable-line no-debugger - generated`,
    `/** oxlint-disable */\n${code}`,
    `// see oxlint-disable\n${code}`,
    `// OXLINT-DISABLE\n${code}`,
    `// oxlint-disable: generated\n${code}`,
    `/* oxlint-disable-all */\n${code}`,
    `/* oxlint-disable -generated */\n${code}`,
    `export const a = '/* oxlint-disable */';\n${code}`,
    `export const a = \`\n// oxlint-disable\n\`;\n${code}`,
    `export const a = /[//] oxlint-disable/u;\n${code}`,
];

test('every bare form is reported with file and line', () => {
    for (const source of bare) {
        const comment = source.split('\n').findIndex((l) => /lint-/u.test(l));
        const opening = source.startsWith('/*\n') ? 1 : comment + 1;
        const problems = findBareDisables('src/a.js', `${source}\n`);
        assert.equal(problems.length, 1, source);
        assert.match(
            problems[0] ?? '',
            new RegExp(`^src/a\\.js:${opening}: .*names no rule`, 'u'),
            source,
        );
    }
});

test('comments that name rules, other comments and strings pass', () => {
    for (const source of harmless)
        assert.deepEqual(findBareDisables('a.js', source), [], source);
});

test('a comment on the first line, or alone in a file, is reported', () => {
    for (const source of [
        '/* oxlint-disable */',
        '/* oxlint-disable */\n',
        '\uFEFF/* oxlint-disable */\nexport {};\n',
        '/* oxlint-disable */\r\nexport {};\r\n',
    ])
        assert.match(
            findBareDisables('a.ts', source)[0] ?? '',
            /^a\.ts:1: /u,
            source,
        );
});

test('comments are found wherever code has them', () => {
    for (const [path, source] of [
        ['a.ts', 'export const a = {\n    b: 1, // oxlint-disable-line\n};'],
        ['a.ts', 'export function a() {\n    // oxlint-disable-next-line\n}'],
        ['a.ts', 'export const a = `${1 /* oxlint-disable */}`;'],
        ['a.ts', 'export const a = 1;\n// oxlint-disable'],
        [
            'a.tsx',
            'export const A = () => (\n<p>\n{/* oxlint-disable */}\n</p>\n);',
        ],
        ['a.jsx', 'export const A = () => <p>{\n// oxlint-disable\n}</p>;'],
        ['a.js', 'export const A = <p // oxlint-disable-line\n/>;'],
        ['a.vue', '<template />\n<script>\n// oxlint-disable\n</script>'],
        ['a.svelte', '<script lang="ts">\n\n// oxlint-disable\n</script>'],
        ['a.astro', '---\n\n// oxlint-disable\n---\n<p />'],
    ] as const)
        assert.equal(findBareDisables(path, source).length, 1, source);
});

test('JSX text that looks like a comment passes', () => {
    for (const source of [
        'export const A = <p>// oxlint-disable</p>;',
        'export const A = <p>\n    /* oxlint-disable */\n</p>;',
        'export const A = <p><br />// oxlint-disable\n</p>;',
    ])
        assert.deepEqual(findBareDisables('a.tsx', source), [], source);
});

test('the files Oxlint checks are scanned, and no others', () => {
    for (const path of ['a.js', 'a.mjs', 'a.cjs', 'a.jsx', 'a.d.ts', 'a.mts'])
        assert.equal(isLinted(path), true, path);
    for (const path of ['a.md', 'a.css', 'a.json', 'a.ps1', '.githooks/x'])
        assert.equal(isLinted(path), false, path);
});

test('the listed files are read and reported by their own paths', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-disables-'));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src', 'bad.ts'), '/* oxlint-disable */\n');
    writeFileSync(join(root, 'src', 'good.ts'), 'export {};\n');

    assert.deepEqual(scanFiles(root, ['src/bad.ts', 'src/good.ts']), [
        'src/bad.ts:1: oxlint-disable names no rule; name the rules it disables',
    ]);
});

// Holds the fixtures to what the installed Oxlint does, so that an upgrade that
// reads a new form as bare, or drops one, shows here.
test('Oxlint is silenced by the bare forms and not by the others', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-oxlint-'));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    writeFileSync(
        join(root, 'rules.json'),
        '{ "rules": { "no-debugger": "error" } }',
    );
    const sources = [...bare, ...harmless];
    sources.forEach((source, index) =>
        writeFileSync(join(root, `${index}.js`), `${source}\n`),
    );
    const { stdout } = spawnSync(
        process.execPath,
        [
            fileURLToPath(
                new URL('../node_modules/oxlint/bin/oxlint', import.meta.url),
            ),
            '--config=rules.json',
            '--format=unix',
            '.',
        ],
        { cwd: root, encoding: 'utf8', windowsHide: true },
    );
    const reported = new Set(
        [...stdout.matchAll(/(\d+)\.js:\d+:\d+:.*no-debugger/gu)].map((match) =>
            Number(match[1]),
        ),
    );
    assert.deepEqual(
        sources.filter((_, index) => !reported.has(index)),
        // A comment naming `no-debugger` also silences it, by its name.
        sources.filter(
            (source, index) =>
                index < bare.length || /no-debugger/u.test(source),
        ),
    );
});
