import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

const { appTestsWithoutBuild, testConcurrency } = (await import(
    new URL('../scripts/run-tests.mjs', import.meta.url).href
)) as typeof import('../scripts/run-tests.mjs');

test('half the cores run test files by default, from one file to six', () => {
    assert.equal(testConcurrency({}, 64), 6);
    assert.equal(testConcurrency({}, 16), 6);
    assert.equal(testConcurrency({}, 12), 6);
    assert.equal(testConcurrency({}, 8), 4);
    assert.equal(testConcurrency({}, 5), 2);
    assert.equal(testConcurrency({}, 1), 1);
});

test('DISCFOLIO_TEST_CONCURRENCY sets the number of test files at once', () => {
    const at = (value: string) =>
        testConcurrency({ DISCFOLIO_TEST_CONCURRENCY: value }, 16);
    assert.equal(at('1'), 1);
    assert.equal(at('20'), 20);
    assert.equal(at(''), 6);
});

test('a limit that is not a whole number of at least 1 is refused', () => {
    for (const value of ['0', '-2', '1.5', 'all'])
        assert.throws(
            () => testConcurrency({ DISCFOLIO_TEST_CONCURRENCY: value }, 16),
            /DISCFOLIO_TEST_CONCURRENCY/u,
            value,
        );
});

test('app test files named for a run without the test build are found', () => {
    const app = 'tests/browser.app.test.ts';
    assert.deepEqual(appTestsWithoutBuild(['tests/health.test.ts', app]), [
        app,
    ]);
    assert.deepEqual(appTestsWithoutBuild(['tests/**/!(*.app).test.ts']), []);
    assert.deepEqual(
        appTestsWithoutBuild(['--test-global-setup=./setup.mjs', app]),
        [],
    );
});

test('a run of an app test without the test build is refused at once', () => {
    const result = spawnSync(
        process.execPath,
        ['scripts/run-tests.mjs', 'tests/browser.app.test.ts'],
        { windowsHide: true, encoding: 'utf8', timeout: 30_000 },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /npm test -- tests\/browser\.app\.test\.ts/u);
});

test('each test process has a config directory of its own, removed when it exits', () => {
    // The second process inherits the first one's settings, as test processes
    // inherit the runner's.
    const start = (env: NodeJS.ProcessEnv) => {
        const result = spawnSync(
            process.execPath,
            [
                '--import',
                './tests/setup/isolate-local-state.mjs',
                '--eval',
                `const directory = process.env.DISCFOLIO_CONFIG_DIR;
                console.log(JSON.stringify({ directory, existed: require('node:fs').existsSync(directory) }));`,
            ],
            { windowsHide: true, encoding: 'utf8', env },
        );
        assert.equal(result.status, 0, result.stderr);
        return JSON.parse(result.stdout) as {
            directory: string;
            existed: boolean;
        };
    };
    const first = start(process.env);
    const second = start({
        ...process.env,
        DISCFOLIO_CONFIG_DIR: first.directory,
    });
    const own = process.env.DISCFOLIO_CONFIG_DIR;
    assert.equal(
        new Set([own, first.directory, second.directory]).size,
        3,
        'three processes, three directories',
    );
    for (const { directory, existed } of [first, second]) {
        assert.equal(existed, true);
        assert.equal(existsSync(directory), false);
    }
});
