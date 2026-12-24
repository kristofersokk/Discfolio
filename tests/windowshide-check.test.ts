import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { findMissingWindowsHide, scanDirectories } = (await import(
    new URL('../scripts/windowshide-check.mjs', import.meta.url).href
)) as typeof import('../scripts/windowshide-check.mjs');

test('a spawn without windowsHide is reported with file and line', () => {
    const text = [
        "import { spawn } from 'node:child_process';",
        '',
        "const child = spawn('node', ['a.js'], { stdio: 'inherit' });",
    ].join('\n');
    assert.deepEqual(findMissingWindowsHide('scripts/x.mjs', text), [
        'scripts/x.mjs:3: spawn without windowsHide: true',
    ]);
});

test('every listed function is checked, including multi-line calls', () => {
    for (const name of [
        'spawn',
        'spawnSync',
        'execFile',
        'execFileSync',
        'fork',
    ]) {
        const text = `${name}(\n    'node',\n    [],\n    { stdio: 'ignore' },\n);`;
        assert.equal(findMissingWindowsHide('f.ts', text).length, 1, name);
    }
});

test('calls with windowsHide: true pass', () => {
    const text = `spawnSync('node', [], {\n    stdio: 'ignore',\n    windowsHide: true,\n});`;
    assert.deepEqual(findMissingWindowsHide('f.ts', text), []);
});

test('windowsHide: false still fails', () => {
    const text = `spawn('node', [], { windowsHide: false });`;
    assert.equal(findMissingWindowsHide('f.ts', text).length, 1);
});

test('method calls such as orm.em.fork() and imports are ignored', () => {
    const text = `import { spawn } from 'node:child_process';\nconst em = orm.em.fork();`;
    assert.deepEqual(findMissingWindowsHide('f.ts', text), []);
});

test('promisify(execFile) wrappers are reported unless hidden', () => {
    assert.equal(
        findMissingWindowsHide('f.ts', 'const run = promisify(execFile);')
            .length,
        1,
    );
});

test('scanDirectories fails on a fixture and passes on a fixed one', () => {
    const root = mkdtempSync(join(tmpdir(), 'windowshide-'));
    try {
        mkdirSync(join(root, 'scripts'));
        writeFileSync(join(root, 'scripts', 'bad.mjs'), "spawn('node', []);\n");
        assert.deepEqual(scanDirectories(root, ['scripts']), [
            'scripts/bad.mjs:1: spawn without windowsHide: true',
        ]);
        writeFileSync(
            join(root, 'scripts', 'bad.mjs'),
            "spawn('node', [], { windowsHide: true });\n",
        );
        assert.deepEqual(scanDirectories(root, ['scripts']), []);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
