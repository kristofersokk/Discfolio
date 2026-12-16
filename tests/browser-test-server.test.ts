import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

test('browser test server refuses to run without isolated storage and catalog settings', () => {
    const env = { ...process.env };
    delete env.DISCFOLIO_CONFIG_DIR;
    delete env.DISCFOLIO_MUSICBRAINZ_URL;
    delete env.DISCFOLIO_ARTWORK_URL;
    const result = spawnSync(
        process.execPath,
        ['scripts/browser-test-server.mjs'],
        { env, encoding: 'utf8', timeout: 5000 },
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
