import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';

const appDir = join(process.cwd(), 'src', 'app');

const build = async (candidates: string[]) => {
    const input = `@import 'tailwindcss';
@import './theme.css';
@source inline("${candidates.join(' ')}");`;
    const result = await postcss([tailwind({ base: process.cwd() })]).process(
        input,
        { from: join(appDir, 'palette-test.css') },
    );
    return result.css;
};

const tokens = [
    'background',
    'surface',
    'border',
    'input',
    'foreground',
    'muted-foreground',
    'primary',
    'primary-foreground',
    'secondary',
    'secondary-foreground',
    'tertiary',
    'tertiary-foreground',
    'wishlist',
    'wishlist-foreground',
    'filled',
    'filled-hover',
    'destructive',
    'destructive-foreground',
    'ring',
];

test('Tailwind default palette colours produce no CSS', async () => {
    const css = await build([
        'bg-red-500',
        'text-amber-400',
        'border-slate-200',
        'bg-white',
        'text-black',
    ]);
    for (const name of ['red-500', 'amber-400', 'slate-200']) {
        assert.ok(!css.includes(name), `${name} should not be generated`);
    }
    assert.doesNotMatch(css, /\.(bg-white|text-black)\b/);
});

test('every approved token has a colour utility', async () => {
    const css = await build(tokens.map((name) => `bg-${name}`));
    for (const name of tokens) {
        assert.ok(css.includes(`.bg-${name}`), `bg-${name} missing`);
    }
});

test('removed tokens produce no CSS and are not referenced', async () => {
    const removed = [
        'brand',
        'library',
        'library-foreground',
        'library-hover',
        'library-mark',
        'accent',
        'muted',
        'card',
        'popover',
        'error-indicator',
        'wishlist-hover',
        'wishlist-mark',
    ];
    const css = await build(removed.map((name) => `bg-${name}`));
    for (const name of removed) {
        assert.ok(!css.includes(`.bg-${name} `), `bg-${name} should not exist`);
    }
    const globals = readFileSync(join(appDir, 'globals.css'), 'utf8');
    assert.doesNotMatch(
        globals,
        /--color-(brand|library|accent|muted\)|muted;|card|popover|error-indicator|wishlist-hover|wishlist-mark)/,
    );
});
