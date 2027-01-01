import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { z } from 'zod';

const root = resolve('.');
const dir = mkdtempSync(join(tmpdir(), 'musicbrainz-queue-'));
after(() => rmSync(dir, { recursive: true, force: true }));

// The project's own configuration, so that the test covers which files the
// rules apply to.
const config = join(dir, '.oxlintrc.json');
writeFileSync(
    config,
    readFileSync(join(root, '.oxlintrc.json'), 'utf8').replace(
        './scripts/lint/discfolio-plugin.mjs',
        join(root, 'scripts/lint/discfolio-plugin.mjs').replaceAll('\\', '/'),
    ),
);

/** Lints the source as the file at the path, and returns the output. */
function lint(source: string, path: string) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
    return spawnSync(
        process.execPath,
        [join(root, 'node_modules/oxlint/bin/oxlint'), '-c', config, file],
        { encoding: 'utf8', cwd: dir, windowsHide: true },
    );
}

const uses = [
    'export const queue = globalThis.discfolioMusicBrainzQueue;\n',
    'export const queue = discfolioMusicBrainzQueue;\n',
    'export const { discfolioMusicBrainzQueue: queue } = globalThis;\n',
    'globalThis.discfolioMusicBrainzQueue = undefined;\n',
];

test('only the request module of src may use the queue', () => {
    for (const use of uses) {
        for (const path of [
            'src/catalog/musicbrainz-albums.ts',
            'src/app/api/albums/route.ts',
        ]) {
            const { status, stdout } = lint(use, path);
            assert.notEqual(status, 0, `${path}: ${use}`);
            assert.match(stdout, /no-restricted-(?:globals|properties)/u);
        }
        const { status, stdout } = lint(
            use,
            'src/catalog/musicbrainz-request.ts',
        );
        assert.equal(status, 0, stdout);
    }
});

test('a request module that is loaded twice keeps one queue', async (t) => {
    const load = (
        copy: string,
    ): Promise<typeof import('@/catalog/musicbrainz-request')> =>
        import(
            new URL(
                `../src/catalog/musicbrainz-request.ts?copy=${copy}`,
                import.meta.url,
            ).href
        );
    const copies = [await load('first'), await load('second')];
    assert.notEqual(
        copies[0]?.requestValidated,
        copies[1]?.requestValidated,
        'the module was loaded once',
    );

    const times: number[] = [];
    t.mock.method(globalThis, 'fetch', () => {
        times.push(performance.now());
        return Promise.resolve(Response.json({}));
    });
    await Promise.all(
        copies.map(({ requestValidated }) =>
            requestValidated('artist', new URLSearchParams(), {
                schema: z.object({}),
                label: 'Artist',
                invalid: 'Invalid.',
            }),
        ),
    );
    assert.equal(times.length, 2);
    // A timer may fire a few milliseconds early.
    assert.ok((times[1] ?? 0) - (times[0] ?? 0) > 950, String(times));
});
