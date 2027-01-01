import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';

const { parseShotArgs } = (await import(
    new URL('../scripts/shot.mjs', import.meta.url).href
)) as typeof import('../scripts/shot.mjs');

const required = ['--url', '/d', '--selector', 'a', '--out', 'o'];

function temporaryFolder(context: TestContext) {
    const dir = mkdtempSync(join(tmpdir(), 'shot-args-'));
    context.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

test('parses repeated selectors, widths and outlines nothing by default', () => {
    const args = parseShotArgs([
        '--url',
        '/demo/library',
        '--selector',
        '.a',
        '--selector',
        '.b',
        '--widths',
        '1280,390',
        '--out',
        '.scratch/x',
    ]);
    assert.equal(args.url, '/demo/library');
    assert.deepEqual(args.selectors, ['.a', '.b']);
    assert.deepEqual(args.widths, [1280, 390]);
    assert.equal(args.outline, undefined);
    assert.equal(args.out, '.scratch/x');
});

test('uses an explicit outline, wait and timeout', () => {
    const args = parseShotArgs([
        '--url',
        'http://localhost:1/',
        '--selector',
        'main',
        '--outline',
        'h1',
        '--wait',
        'h1',
        '--click',
        'button.a',
        '--click',
        'button.b',
        '--timeout',
        '5000',
        '--out',
        'o',
    ]);
    assert.equal(args.outline, 'h1');
    assert.equal(args.wait, 'h1');
    assert.deepEqual(args.steps, [
        { click: 'button.a' },
        { click: 'button.b' },
    ]);
    assert.equal(args.timeout, 5000);
    assert.deepEqual(args.widths, [1280, 390]);
});

test('rejects missing required options and bad values', () => {
    const ok = ['--url', '/d', '--selector', 'a', '--out', 'o'];
    assert.doesNotThrow(() => parseShotArgs(ok));
    assert.throws(() => parseShotArgs(ok.slice(2)), /--url is required/u);
    assert.throws(
        () => parseShotArgs(['--url', '/d', '--out', 'o']),
        /--selector/u,
    );
    assert.throws(() => parseShotArgs(ok.slice(0, 4)), /--out is required/u);
    assert.throws(
        () => parseShotArgs([...ok, '--widths', '12,x']),
        /--widths/u,
    );
    assert.throws(
        () => parseShotArgs([...ok, '--bogus', '1']),
        /Unknown option/u,
    );
    assert.throws(() => parseShotArgs([...ok, '--wait']), /needs a value/u);
});

test('a recipe supplies the options and flags override them', async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'shot-recipes-'));
    try {
        writeFileSync(
            join(dir, 'sample.json'),
            JSON.stringify({
                url: '/albums/1',
                clicks: ['role=button[name="A"]', 'text=B'],
                selectors: ['[role=dialog]'],
                holds: ['**/api/a'],
                outline: '.x',
                widths: [800],
                height: 1400,
                out: '.scratch/shots/sample',
            }),
        );
        const fromRecipe = parseShotArgs(['--recipe', 'sample'], {
            recipeDir: dir,
        });
        assert.equal(fromRecipe.url, '/albums/1');
        assert.deepEqual(fromRecipe.steps, [
            { click: 'role=button[name="A"]' },
            { click: 'text=B' },
        ]);
        assert.deepEqual(fromRecipe.selectors, ['[role=dialog]']);
        assert.deepEqual(fromRecipe.holds, ['**/api/a']);
        assert.equal(fromRecipe.outline, '.x');
        assert.deepEqual(fromRecipe.widths, [800]);
        assert.equal(fromRecipe.height, 1400);
        assert.equal(fromRecipe.out, '.scratch/shots/sample');

        const overridden = parseShotArgs(
            [
                '--recipe',
                'sample',
                '--widths',
                '390',
                '--selector',
                '.y',
                '--out',
                'o',
                '--click',
                '.c',
                '--hold',
                '**/b',
                '--hold',
                '**/c',
            ],
            { recipeDir: dir },
        );
        assert.deepEqual(overridden.widths, [390]);
        assert.deepEqual(overridden.selectors, ['.y']);
        assert.deepEqual(overridden.steps, [{ click: '.c' }]);
        assert.deepEqual(overridden.holds, ['**/b', '**/c']);
        assert.equal(overridden.out, 'o');
        assert.equal(overridden.outline, '.x');
        assert.equal(overridden.url, '/albums/1');

        assert.throws(
            () => parseShotArgs(['--recipe', 'missing'], { recipeDir: dir }),
            /No recipe "missing"/u,
        );
        assert.throws(
            () => parseShotArgs(['--recipe', '../x'], { recipeDir: dir }),
            /recipe name/u,
        );
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('the committed collection-dialog recipe is valid', () => {
    const args = parseShotArgs(['--recipe', 'collection-dialog']);
    assert.ok(args.url && args.selectors.length > 0 && args.out);
    assert.ok(args.steps.length >= 3);
});

test('the committed recipes outline nothing', async () => {
    const { readdirSync } = await import('node:fs');
    const recipes = readdirSync(
        new URL('../scripts/shot-recipes/', import.meta.url),
    ).map((file) => file.replace(/\.json$/u, ''));
    assert.ok(recipes.length > 0);
    for (const name of recipes)
        assert.equal(
            parseShotArgs(['--recipe', name]).outline,
            undefined,
            name,
        );
});

test('a recipe with a bad width, height or timeout fails like the matching flag', async (context) => {
    const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const recipeDir = mkdtempSync(join(tmpdir(), 'shot-recipes-'));
    context.after(() => rmSync(recipeDir, { recursive: true, force: true }));
    const recipe = { url: '/d', selectors: ['a'], out: 'o' };
    const ok = ['--url', '/d', '--selector', 'a', '--out', 'o'];
    const message = (run: () => unknown) => {
        try {
            run();
        } catch (error) {
            return error instanceof Error ? error.message : String(error);
        }
        return 'no error';
    };
    for (const [key, value, flag, flagValue] of [
        ['widths', [800, 0], '--widths', '800,0'],
        ['widths', [], '--widths', ''],
        ['widths', 'wide', '--widths', 'wide'],
        ['height', -5, '--height', '-5'],
        ['height', 1.5, '--height', '1.5'],
        ['timeout', 'soon', '--timeout', 'soon'],
        ['timeout', null, '--timeout', 'null'],
    ] as const) {
        writeFileSync(
            join(recipeDir, 'bad.json'),
            JSON.stringify({ ...recipe, [key]: value }),
        );
        const expected = message(() => parseShotArgs([...ok, flag, flagValue]));
        assert.match(expected, new RegExp(`^${flag} must be`, 'u'));
        assert.equal(
            message(() => parseShotArgs(['--recipe', 'bad'], { recipeDir })),
            expected,
            `${key}: ${JSON.stringify(value)}`,
        );
    }
});

test('clicks, key presses and hovers keep the order they were given in', () => {
    const args = parseShotArgs([
        ...required,
        '--press',
        'Tab',
        '--click',
        '.a',
        '--hover',
        '.b',
        '--press',
        'Shift+Tab',
    ]);
    assert.deepEqual(args.steps, [
        { press: 'Tab' },
        { click: '.a' },
        { hover: '.b' },
        { press: 'Shift+Tab' },
    ]);
});

test('--fail and --answer name the requests that they change', (context) => {
    const body = join(temporaryFolder(context), 'an answer.json');
    writeFileSync(body, '{}');
    const args = parseShotArgs([
        ...required,
        '--fail',
        '**/api/a',
        '--fail',
        '**/api/b',
        '--answer',
        `**/api/c 503 ${body}`,
        '--answer',
        '**/api/d 404',
    ]);
    assert.deepEqual(args.fails, ['**/api/a', '**/api/b']);
    assert.deepEqual(args.answers, [
        { pattern: '**/api/c', status: 503, file: body },
        { pattern: '**/api/d', status: 404, file: undefined },
    ]);

    for (const [answer, message] of [
        ['**/api/c', /^--answer must be/u],
        ['**/api/c ok', /^--answer must be/u],
        ['**/api/c 99', /^--answer must be/u],
        ['**/api/c 700', /^--answer must be/u],
        [`**/api/c 200 ${body}.missing`, /^--answer has no file/u],
    ] as const)
        assert.throws(
            () => parseShotArgs([...required, '--answer', answer]),
            { message },
            answer,
        );
});

test('a recipe has steps, failures and answers, which flags replace', (context) => {
    const recipeDir = temporaryFolder(context);
    const body = join(recipeDir, 'body.json');
    writeFileSync(body, '{}');
    const recipe = { url: '/d', selectors: ['a'], out: 'o' };
    const write = (options: object) =>
        writeFileSync(
            join(recipeDir, 'states.json'),
            JSON.stringify({ ...recipe, ...options }),
        );
    const read = (...flags: string[]) =>
        parseShotArgs(['--recipe', 'states', ...flags], { recipeDir });

    write({
        steps: [{ click: '.a' }, { press: 'Escape' }, { hover: '.b' }],
        fails: ['**/api/a'],
        answers: [`**/api/b 503 ${body}`],
    });
    const args = read();
    assert.deepEqual(args.steps, [
        { click: '.a' },
        { press: 'Escape' },
        { hover: '.b' },
    ]);
    assert.deepEqual(args.fails, ['**/api/a']);
    assert.deepEqual(args.answers, [
        { pattern: '**/api/b', status: 503, file: body },
    ]);

    const replaced = read(
        '--press',
        'Tab',
        '--fail',
        '**/c',
        '--answer',
        '**/d 404',
    );
    assert.deepEqual(replaced.steps, [{ press: 'Tab' }]);
    assert.deepEqual(replaced.fails, ['**/c']);
    assert.deepEqual(replaced.answers, [
        { pattern: '**/d', status: 404, file: undefined },
    ]);

    for (const [options, message] of [
        [{ answers: ['**/api/b'] }, /^--answer must be/u],
        [{ steps: [{ tap: '.a' }] }, /^A recipe's steps must be/u],
        [{ steps: ['.a'] }, /^A recipe's steps must be/u],
        [{ steps: [{ click: '.a', press: 'Tab' }] }, /^A recipe's steps/u],
        [{ steps: [{ click: '.a' }], clicks: ['.b'] }, /either steps or/u],
    ] as const) {
        write(options);
        assert.throws(() => read(), { message }, JSON.stringify(options));
    }
});

test(
    '--url takes back the Windows path that Git Bash makes of a path',
    { skip: process.platform !== 'win32' && 'Git Bash is only on Windows' },
    (context) => {
        const root = join(temporaryFolder(context), 'Git');
        mkdirSync(join(root, 'usr', 'bin'), { recursive: true });
        writeFileSync(join(root, 'usr', 'bin', 'msys-2.0.dll'), '');
        // Git Bash writes the folder it is installed in with forward slashes.
        const shell = root.replaceAll('\\', '/');
        const url = (value: string) =>
            parseShotArgs([...required.slice(2), '--url', value]).url;

        assert.equal(url(`${shell}/albums/1#top`), '/albums/1#top');
        assert.equal(url(`${shell}/`), '/');
        assert.equal(url('/albums/1?from=/demo'), '/albums/1?from=/demo');
        assert.equal(url('http://localhost:1/a'), 'http://localhost:1/a');
        assert.throws(
            () => url('C:/no-such-shell/albums/1'),
            /^Error: --url is the Windows path "C:\/no-such-shell\/albums\/1"/u,
        );
    },
);

test('--changes-after counts the steps that come before the changes', (context) => {
    const recipeDir = temporaryFolder(context);
    writeFileSync(
        join(recipeDir, 'late.json'),
        JSON.stringify({
            url: '/d',
            selectors: ['a'],
            out: 'o',
            steps: [{ click: '.a' }, { press: 'Escape' }],
            holds: ['**/api/a'],
            changesAfter: 1,
        }),
    );
    const read = (...flags: string[]) =>
        parseShotArgs(['--recipe', 'late', ...flags], { recipeDir });
    assert.equal(parseShotArgs(required).changesAfter, undefined);
    assert.equal(read().changesAfter, 1);
    assert.equal(read('--changes-after', '0').changesAfter, 0);
    assert.equal(read('--changes-after', '2').changesAfter, 2);

    for (const value of ['-1', '1.5', 'load'])
        assert.throws(() => read('--changes-after', value), {
            message: /^--changes-after must be a whole number/u,
        });
    assert.throws(() => read('--changes-after', '3'), {
        message: /^--changes-after is 3, but there are only 2 steps/u,
    });
    // The flag's clicks replace the recipe's steps, which it counts.
    assert.throws(() => read('--click', '.b', '--changes-after', '2'), {
        message: /^--changes-after is 2, but there are only 1 steps/u,
    });
    assert.throws(() => parseShotArgs([...required, '--changes-after', '0']), {
        message: /^--changes-after needs --hold, --fail or --answer/u,
    });
});
