import assert from 'node:assert/strict';
import { test } from 'node:test';

const { parseShotArgs } = (await import(
    new URL('../scripts/shot.mjs', import.meta.url).href
)) as typeof import('../scripts/shot.mjs');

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
    assert.deepEqual(args.clicks, ['button.a', 'button.b']);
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
        assert.deepEqual(fromRecipe.clicks, [
            'role=button[name="A"]',
            'text=B',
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
        assert.deepEqual(overridden.clicks, ['.c']);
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
    assert.ok(args.clicks.length >= 3);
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
