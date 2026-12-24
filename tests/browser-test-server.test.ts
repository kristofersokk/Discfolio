import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import tailwindcss from '@tailwindcss/postcss';
import postcss from 'postcss';

test('browser test server refuses to run without isolated storage and catalog settings', () => {
    const env = { ...process.env };
    delete env.DISCFOLIO_CONFIG_DIR;
    delete env.DISCFOLIO_MUSICBRAINZ_URL;
    delete env.DISCFOLIO_ARTWORK_URL;
    const result = spawnSync(
        process.execPath,
        ['scripts/browser-test-server.mjs'],
        { windowsHide: true, env, encoding: 'utf8', timeout: 5000 },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /isolated.*storage.*catalog/i);
});

test('browser test server refuses nonlocal catalog endpoints', () => {
    for (const [catalog, artwork] of [
        ['https://example.invalid/', 'http://127.0.0.1:1/'],
        ['http://127.0.0.1:1/', 'https://example.invalid/'],
        ['not a URL', 'http://127.0.0.1:1/'],
    ]) {
        const result = spawnSync(
            process.execPath,
            ['scripts/browser-test-server.mjs'],
            {
                windowsHide: true,
                env: {
                    ...process.env,
                    DISCFOLIO_CONFIG_DIR: '.scratch',
                    DISCFOLIO_MUSICBRAINZ_URL: catalog,
                    DISCFOLIO_ARTWORK_URL: artwork,
                },
                encoding: 'utf8',
                timeout: 5000,
            },
        );
        assert.equal(result.status, 1);
        assert.match(result.stderr, /local catalog/i);
    }
});

test('browser test servers do not rebuild when a test database in .scratch changes', async () => {
    // Webpack watches what the Tailwind stylesheet depends on. A test
    // database in .scratch must not be among them, or each write rebuilds the
    // page while the test loads it.
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'watch-'));
    try {
        writeFileSync(join(directory, 'discfolio.db'), '');
        const from = resolve('src', 'app', 'globals.css');
        const result = await postcss([tailwindcss()]).process(
            readFileSync(from, 'utf8'),
            { from },
        );
        const watched = result.messages.flatMap((message) =>
            message.type === 'dependency'
                ? [String(message.file)]
                : message.type === 'dir-dependency'
                  ? [String(message.dir)]
                  : [],
        );
        assert.ok(watched.includes(resolve('src')));
        const scratch = resolve('.scratch');
        assert.deepEqual(
            watched.filter(
                (path) => path === scratch || path.startsWith(scratch + sep),
            ),
            [],
        );
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});
