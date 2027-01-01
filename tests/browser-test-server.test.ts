import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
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

test('browser test server refuses nonlocal services for Artist images and descriptions', () => {
    for (const name of [
        'DISCFOLIO_WIKIDATA_URL',
        'DISCFOLIO_COMMONS_URL',
        'DISCFOLIO_WIKIPEDIA_URL',
    ]) {
        const result = startWith([], {
            DISCFOLIO_TEST_BUILD: '',
            [name]: 'https://example.invalid/',
        });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /local catalog/i);
    }
});

// Starts the server with valid storage and catalog settings.
function startWith(args: string[], settings: Record<string, string>) {
    return spawnSync(
        process.execPath,
        ['scripts/browser-test-server.mjs', ...args],
        {
            windowsHide: true,
            env: {
                ...process.env,
                DISCFOLIO_CONFIG_DIR: '.scratch',
                DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                ...settings,
            },
            encoding: 'utf8',
            timeout: 5000,
        },
    );
}

test('browser test server refuses a test build that this run did not make', () => {
    const result = startWith([], { DISCFOLIO_TEST_BUILD: '' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /npm test/u);
});

// Otherwise the test's requests would go to the server that has the port.
test('browser test server exits when its port is taken', async () => {
    const other = createServer();
    other.listen(0, '127.0.0.1');
    await once(other, 'listening');
    try {
        const address = other.address();
        assert.ok(address && typeof address !== 'string');
        const result = startWith([], {
            DISCFOLIO_TEST_BUILD: '1',
            PORT: String(address.port),
        });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /EADDRINUSE/u);
    } finally {
        other.close();
    }
});

test('a dev server refuses to build over the shared test build', () => {
    for (const name of ['', 'test']) {
        const result = startWith(['--dev'], { DISCFOLIO_NEXT_DIST_DIR: name });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /build name of its own/u);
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
        // A shell on Windows may spell the drive letter in either case, so
        // compare the paths as the file system spells them.
        const watched = result.messages
            .flatMap((message) =>
                message.type === 'dependency'
                    ? [String(message.file)]
                    : message.type === 'dir-dependency'
                      ? [String(message.dir)]
                      : [],
            )
            .map((path) => realpathSync.native(path));
        assert.ok(watched.includes(realpathSync.native('src')));
        const scratch = realpathSync.native('.scratch');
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
