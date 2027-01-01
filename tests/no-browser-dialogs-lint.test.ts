import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';

const root = resolve('.');
const dir = mkdtempSync(join(root, '.scratch', 'browser-dialogs-'));
after(() => rmSync(dir, { recursive: true, force: true }));

/** Lints the code with the project's own configuration. */
function lint(source: string) {
    const file = join(dir, 'page.tsx');
    writeFileSync(file, source);
    return spawnSync(
        process.execPath,
        [
            join(root, 'node_modules/oxlint/bin/oxlint'),
            '-c',
            join(root, '.oxlintrc.json'),
            '--no-ignore',
            file,
        ],
        { encoding: 'utf8', cwd: root, windowsHide: true },
    );
}

test('the browser’s alert, confirm and prompt fail', () => {
    for (const call of ['alert', 'confirm', 'prompt'])
        for (const object of ['', 'window.', 'globalThis.']) {
            const { status, stdout } = lint(
                `export const ask = () => ${object}${call}('Sure?');\n`,
            );
            assert.notEqual(status, 0, `${object}${call}`);
            assert.match(stdout, /no-alert/u, `${object}${call}`);
        }
});

test('a function of the app’s own with such a name passes', () => {
    const { status, stdout } = lint(
        `import { confirm } from './own';\nexport const ask = () => confirm('Sure?');\n`,
    );
    assert.equal(status, 0, stdout);
});
