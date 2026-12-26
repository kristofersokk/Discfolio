import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import type { NextConfig } from 'next';

const configUrl = pathToFileURL(resolve('next.config.ts')).href;
let loads = 0;

// Loads the Next config as a server started with this build name would.
async function load(name: string | undefined) {
    const previous = process.env.DISCFOLIO_NEXT_DIST_DIR;
    if (name === undefined) delete process.env.DISCFOLIO_NEXT_DIST_DIR;
    else process.env.DISCFOLIO_NEXT_DIST_DIR = name;
    try {
        // The query makes each load evaluate the config again.
        const loaded: { default: NextConfig } = await import(
            `${configUrl}?load=${++loads}`
        );
        return loaded.default;
    } finally {
        if (previous === undefined) delete process.env.DISCFOLIO_NEXT_DIST_DIR;
        else process.env.DISCFOLIO_NEXT_DIST_DIR = previous;
    }
}

test('a build name maps to a folder under .builds', async () => {
    for (const name of ['demo', 'test', 'gallery-demo']) {
        const config = await load(name);
        assert.equal(config.distDir, `.builds/${name}`);
        assert.equal(config.typescript?.tsconfigPath, 'tsconfig.isolated.json');
    }
});

test('without a build name the app builds into the default folder', async () => {
    const config = await load(undefined);
    assert.equal(config.distDir, undefined);
    assert.equal(config.typescript, undefined);
});

test('a path or an unsafe build name is refused', async () => {
    for (const name of [
        '.next-test',
        '.builds/test',
        '../test',
        'a/b',
        'a\\b',
        '..',
        'Test',
        'test2',
        'my_build',
        ' test',
    ])
        await assert.rejects(load(name), /DISCFOLIO_NEXT_DIST_DIR/u, name);
});
