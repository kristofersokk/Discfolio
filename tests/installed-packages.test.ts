import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { checkInstalled } = (await import(
    new URL('../scripts/installed-packages.mjs', import.meta.url).href
)) as typeof import('../scripts/installed-packages.mjs');

const root = { version: '0.1.0' };
const react = { 'node_modules/react': { version: '19.3.1' } };
const binding = {
    'node_modules/@oxlint/binding-linux-x64-gnu': {
        version: '1.98.0',
        optional: true,
    },
};

test('an install that has every package of the lockfile matches', () => {
    // Only package-lock.json lists the project itself, under an empty path.
    const locked = { '': root, ...react, ...binding };
    assert.equal(checkInstalled(locked, { ...react, ...binding }), undefined);
});

test('an optional package that npm skipped is not a difference', () => {
    assert.equal(checkInstalled({ ...react, ...binding }, react), undefined);
});

test('a missing package is refused, naming it and npm ci', () => {
    const nested = 'node_modules/next/node_modules/postcss';
    const refusal = checkInstalled(
        { ...react, [nested]: { version: '8.5.35' } },
        react,
    );
    assert.match(refusal ?? '', /next\/node_modules\/postcss 8\.5\.35/u);
    assert.match(refusal ?? '', /npm ci/u);
});

test('a different version is refused, also of an optional package', () => {
    for (const locked of [react, binding]) {
        const [path = ''] = Object.keys(locked);
        const refusal = checkInstalled(locked, {
            [path]: { version: '0.9.0' },
        });
        assert.match(refusal ?? '', /0\.9\.0/u);
        assert.match(refusal ?? '', /npm ci/u);
    }
});

test('a package that the lockfile no longer has is refused', () => {
    const refusal = checkInstalled(react, {
        ...react,
        'node_modules/left-pad': { version: '1.3.0' },
    });
    assert.match(refusal ?? '', /left-pad 1\.3\.0/u);
});

test('a long list of differences is cut short', () => {
    const locked = Object.fromEntries(
        Array.from({ length: 40 }, (_, index) => [
            `node_modules/package-${index}`,
            { version: '1.0.0' },
        ]),
    );
    const refusal = checkInstalled(locked, {}) ?? '';
    assert.match(refusal, /and 35 more/u);
    assert.ok(refusal.split('\n').length < 10);
});

// A false alarm would block every commit, so this reads what npm really wrote.
// It runs on each platform that the tests run on, where npm skips other packages.
test('the install that runs these tests matches the lockfile', () => {
    const packages = (path: string) =>
        (
            JSON.parse(
                readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'),
            ) as { packages: Record<string, { version: string }> }
        ).packages;
    assert.equal(
        checkInstalled(
            packages('package-lock.json'),
            packages('node_modules/.package-lock.json'),
        ),
        undefined,
    );
});
