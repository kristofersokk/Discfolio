import assert from 'node:assert/strict';
import { test } from 'node:test';

const { parseShotArgs } = (await import(
    new URL('../scripts/shot.mjs', import.meta.url).href
)) as typeof import('../scripts/shot.mjs');

test('parses repeated selectors, widths and defaults the outline', () => {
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
    assert.equal(args.outline, '.a, .b');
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
