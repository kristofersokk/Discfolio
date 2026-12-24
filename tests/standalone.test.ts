import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('local standalone preparation copies public and build assets', () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-standalone-'));

    try {
        mkdirSync(join(directory, 'public'));
        mkdirSync(join(directory, '.next', 'static'), { recursive: true });
        writeFileSync(join(directory, 'public', 'asset.txt'), 'public asset');
        writeFileSync(
            join(directory, '.next', 'static', 'asset.css'),
            'build asset',
        );

        execFileSync(
            process.execPath,
            [
                fileURLToPath(
                    new URL(
                        '../scripts/prepare-standalone.mjs',
                        import.meta.url,
                    ),
                ),
            ],
            { windowsHide: true, cwd: directory },
        );

        assert.equal(
            readFileSync(
                join(directory, '.next', 'standalone', 'public', 'asset.txt'),
                'utf8',
            ),
            'public asset',
        );
        assert.equal(
            readFileSync(
                join(
                    directory,
                    '.next',
                    'standalone',
                    '.next',
                    'static',
                    'asset.css',
                ),
                'utf8',
            ),
            'build asset',
        );
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});
