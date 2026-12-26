// Global setup of `npm test` (node --test-global-setup): builds the app once
// into `.builds/test`, before any test file starts. App tests start production
// servers on it with scripts/browser-test-server.mjs. It builds on every run, so
// that a stale build can never let a test pass.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function globalSetup() {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-test-build-'));
    try {
        // The build would download Inter from Google; tests use no network. The
        // key is the exact URL that src/app/layout.tsx's font settings give. The
        // font does not exist, so pages use the fallback font.
        const fontMock = join(directory, 'fonts.cjs');
        writeFileSync(
            fontMock,
            `module.exports = ${JSON.stringify({
                'https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap':
                    "@font-face { font-family: 'Inter'; src: local('discfolio-missing-font'); font-weight: 100 900; }",
            })};`,
        );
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
                    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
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
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}
