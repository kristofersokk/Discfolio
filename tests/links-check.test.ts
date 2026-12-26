import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';

const { findBrokenLinks, headingAnchors, repositoryFiles } = (await import(
    new URL('../scripts/links-check.mjs', import.meta.url).href
)) as typeof import('../scripts/links-check.mjs');

// Writes the files into a temporary folder and checks its Markdown files.
function check(context: TestContext, files: Record<string, string>) {
    const root = mkdtempSync(join(tmpdir(), 'links-'));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
    }
    return findBrokenLinks(root, Object.keys(files));
}

test('a link to a missing file is reported with file, line and link', (context) => {
    const problems = check(context, {
        'docs/a.md': '# A\n\nSee [the workflow](../workflow.md).\n',
    });
    assert.deepEqual(problems, ['docs/a.md:3: ../workflow.md (no such file)']);
});

test('links to files, folders and the repository root pass', (context) => {
    const problems = check(context, {
        'docs/a.md': [
            '[b](b.md) [up](../README.md) [root](/docs/b.md)',
            '[folder](sub) [folder](sub/) [here](.) [space](my%20file.txt)',
            '![image](sub/shot.png)',
        ].join('\n'),
        'docs/b.md': '# B',
        'docs/sub/shot.png': '',
        'docs/my file.txt': '',
        'README.md': '# R',
    });
    assert.deepEqual(problems, []);
});

test('a file name in the wrong case is reported, as on Linux', (context) => {
    const problems = check(context, {
        'a.md': '[b](B.md)',
        'b.md': '# B',
    });
    assert.deepEqual(problems, ['a.md:1: B.md (no such file)']);
});

test('web addresses are ignored', (context) => {
    const problems = check(context, {
        'a.md': '[w](https://example.com/x.md#y) [m](mailto:a@example.com) [p](//example.com) <https://example.com>',
    });
    assert.deepEqual(problems, []);
});

test('code blocks, inline code and comments are ignored', (context) => {
    const problems = check(context, {
        'a.md': [
            'Inline `[x](gone.md)` and ``[y](`gone`.md)``.',
            '',
            '```md',
            '[x](gone.md)',
            '```',
            '',
            '- item',
            '',
            '    ~~~~',
            '    [x](gone.md)',
            '    ~~~~',
            '',
            '> ```',
            '> [x](gone.md)',
            '> ```',
            '',
            'Text.',
            '',
            '    [x](gone.md)',
            '',
            'A span over `two',
            '[x](gone.md) lines`.',
            '<!-- [x](gone.md) -->',
            'Escaped \\[x](gone.md).',
        ].join('\n'),
    });
    assert.deepEqual(problems, []);
});

test('links after and between code are still checked', (context) => {
    const problems = check(context, {
        'a.md': [
            '- a stray ` backtick',
            '- [one](one.md) and ` another',
            '',
            '```',
            'code',
            '```',
            '- item',
            '',
            '    continued [two](two.md)',
            'A [link with `code`',
            'over lines](three.md) and [![badge](four.png)](five.md)',
        ].join('\n'),
    });
    assert.deepEqual(problems, [
        'a.md:2: one.md (no such file)',
        'a.md:9: two.md (no such file)',
        'a.md:11: three.md (no such file)',
        'a.md:11: four.png (no such file)',
        'a.md:11: five.md (no such file)',
    ]);
});

test('titles, angle brackets, parentheses and reference definitions', (context) => {
    const problems = check(context, {
        'a.md': [
            '[t](gone.md "A title") [s](<with space.md>) [p](a_(b).md)',
            '[r][ref] and a footnote.[^1]',
            '',
            '[ref]: missing.md "Title"',
            '[ok]: <b c.md>',
            '[^1]: A note.',
        ].join('\n'),
        'a_(b).md': '',
        'b c.md': '',
    });
    assert.deepEqual(problems, [
        'a.md:1: gone.md (no such file)',
        'a.md:1: with space.md (no such file)',
        'a.md:4: missing.md (no such file)',
    ]);
});

test('heading anchors follow GitHub', () => {
    const anchors = headingAnchors(
        [
            '---',
            'name: x',
            '---',
            '# 31: Retro findings, hooks & shells',
            '## The `npm run links:check` script',
            '## See [the spec](../spec.md) and ![icon](i.png) it',
            '## snake_case and _emphasis_ and **bold**',
            '## `<a>` tags <em>here</em> ##',
            '## Ünïcode — dash',
            '## Twice',
            '## Twice',
            '## Twice-1',
            'Setext heading',
            '---',
            '> ### Quoted',
            '```',
            '# not a heading',
            '```',
        ].join('\n'),
    );
    assert.deepEqual(
        [...anchors],
        [
            '31-retro-findings-hooks--shells',
            'the-npm-run-linkscheck-script',
            'see-the-spec-and--it',
            'snake_case-and-emphasis-and-bold',
            'a-tags-here',
            'ünïcode--dash',
            'twice',
            'twice-1',
            'twice-1-1',
            'setext-heading',
            'quoted',
        ],
    );
});

test('an anchor no heading has is reported', (context) => {
    const problems = check(context, {
        'a.md': [
            '# A',
            '[self](#a) [other](b.md#twice-1) [folder](sub#read-me)',
            '[bad](#b) [case](b.md#Twice) [line](code.mjs#L3-L9)',
            '[none](code.mjs#main) [empty](sub2#a) [top](b.md#)',
        ].join('\n'),
        'b.md': '## Twice\n## Twice\n',
        'sub/README.md': '# Read me\n',
        'sub2/x.txt': '',
        'code.mjs': '',
    });
    assert.deepEqual(problems, [
        'a.md:3: #b (no such heading)',
        'a.md:3: b.md#Twice (no such heading)',
        'a.md:4: code.mjs#main (no such heading)',
        'a.md:4: sub2#a (no such heading)',
    ]);
});

test('a fence on the line of its list item ends where the fence or the item does', (context) => {
    const problems = check(context, {
        'a.md': [
            '- ```sh',
            '  [x](code.md)',
            '  ```',
            '- [one](one.md)',
            '',
            '1. - ~~~',
            '     [x](code.md)',
            '',
            '     [x](code.md)',
            '   - [two](two.md)',
            '2. ```',
            '   [x](code.md)',
            '',
            '[three](three.md)',
            '',
            '## Seen',
            '',
            '[seen](#seen)',
        ].join('\n'),
    });
    assert.deepEqual(problems, [
        'a.md:4: one.md (no such file)',
        'a.md:10: two.md (no such file)',
        'a.md:14: three.md (no such file)',
    ]);
});

test('a fence in a block quote ends with the quote', (context) => {
    const problems = check(context, {
        'a.md': [
            '> ```',
            '> [x](code.md)',
            '[one](one.md)',
            '',
            '> - ```',
            '>   [x](code.md)',
            '> [two](two.md)',
            '',
            '- > ```',
            '  > [x](code.md)',
            '  [three](three.md)',
            '',
            '```',
            '> ```',
            '[x](code.md)',
            '```',
            '[four](four.md)',
        ].join('\n'),
    });
    assert.deepEqual(problems, [
        'a.md:3: one.md (no such file)',
        'a.md:7: two.md (no such file)',
        'a.md:11: three.md (no such file)',
        'a.md:17: four.md (no such file)',
    ]);
});

test('text that goes on without its list or quote markers stays one block', (context) => {
    const problems = check(context, {
        'a.md': [
            '- a [link over',
            'lines](one.md)',
            '> a `code',
            '[x](code.md) span`',
            '',
            '- a',
            '  - b',
            '',
            '  back in a',
            '',
            '      [x](code.md)',
        ].join('\n'),
    });
    assert.deepEqual(problems, ['a.md:2: one.md (no such file)']);
});

test('a link to an ignored file is reported, one to a new file is not', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'links-'));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    const git = (...args: string[]) =>
        execFileSync('git', args, { cwd: root, windowsHide: true });
    const add = (path: string, text = '') => {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
    };
    git('init', '-q');
    add('.gitignore', '/out/\n*.log\n');
    add(
        'a.md',
        '[log](docs/x.log) [out](out) [tracked](docs) [new](new/ü.md) [folder](new/) [gone](gone.md)',
    );
    add('docs/kept.txt');
    add('gone.md');
    git('add', '.');
    rmSync(join(root, 'gone.md'));
    add('docs/x.log');
    add('out/b.md');
    add('new/ü.md');
    assert.deepEqual(findBrokenLinks(root, repositoryFiles(root)), [
        'a.md:1: docs/x.log (no such file)',
        'a.md:1: out (no such file)',
        'a.md:1: gone.md (no such file)',
    ]);
});
