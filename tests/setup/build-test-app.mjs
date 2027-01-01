// Global setup of `npm test` (node --test-global-setup): builds the app once
// into `.builds/test`, before any test file starts. App tests start production
// servers on it with scripts/browser-test-server.mjs. It builds on every run, so
// that a stale build can never let a test pass.
import { spawnSync } from 'node:child_process';

export function globalSetup() {
    const started = Date.now();
    const build = spawnSync(
        process.execPath,
        ['node_modules/next/dist/bin/next', 'build'],
        {
            windowsHide: true,
            encoding: 'utf8',
            env: {
                ...process.env,
                NODE_ENV: 'production',
                DISCFOLIO_NEXT_DIST_DIR: 'test',
                NEXT_TELEMETRY_DISABLED: '1',
            },
        },
    );
    if (build.status !== 0)
        throw new Error(
            `The test build failed:\n${build.stdout}\n${build.stderr}`,
            { cause: build.error },
        );
    console.log(
        `Built the app for tests in ${Math.round((Date.now() - started) / 1000)}s.`,
    );
    // Test processes inherit it; the browser test server requires it.
    process.env.DISCFOLIO_TEST_BUILD = '1';
}
