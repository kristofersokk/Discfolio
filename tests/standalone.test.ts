import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { copyOutput, stop } = (await import(
    new URL('../scripts/standalone-checks.mjs', import.meta.url).href
)) as typeof import('../scripts/standalone-checks.mjs');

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

test('an output with a link that leads out of it is not copied', () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-standalone-'));
    const output = join(directory, 'output');
    const outside = join(directory, 'outside');
    const app = join(directory, 'app');

    try {
        mkdirSync(join(output, 'node_modules'), { recursive: true });
        mkdirSync(outside);
        writeFileSync(join(outside, 'index.js'), '');
        // A junction needs no rights on Windows; elsewhere the type is ignored.
        symlinkSync(
            outside,
            join(output, 'node_modules', 'package'),
            'junction',
        );

        assert.throws(
            () => copyOutput(output, app),
            /leads out of the output/u,
        );
        assert.equal(existsSync(app), false);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});

test('an output with a link within it is copied with what it points to', () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-standalone-'));
    const output = join(directory, 'output');
    const app = join(directory, 'app');

    try {
        mkdirSync(join(output, 'package'), { recursive: true });
        writeFileSync(join(output, 'package', 'index.js'), 'package');
        writeFileSync(join(output, '.env'), '');
        symlinkSync(join(output, 'package'), join(output, 'link'), 'junction');

        copyOutput(output, app);
        rmSync(output, { recursive: true, force: true });

        assert.equal(
            readFileSync(join(app, 'link', 'index.js'), 'utf8'),
            'package',
        );
        assert.equal(existsSync(join(app, '.env')), false);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});

test('a killed process can be stopped again', async () => {
    const child = spawn(
        process.execPath,
        ['-e', "console.log('ready'); setInterval(() => {}, 1000);"],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    let timer;
    try {
        await once(child.stdout, 'data');
        await stop(child);

        const limit = new Promise((resolve) => {
            timer = setTimeout(resolve, 5000, 'still waiting');
        });
        assert.equal(
            await Promise.race([stop(child).then(() => 'stopped'), limit]),
            'stopped',
        );
    } finally {
        clearTimeout(timer);
        child.kill();
    }
});
