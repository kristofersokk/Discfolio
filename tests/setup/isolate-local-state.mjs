// Preloaded by `npm test` (node --import) in the test runner and in every test
// process. It keeps tests away from the developer's local state:
// - DISCFOLIO_CONFIG_DIR points at a throwaway directory, so a test that does
//   not set up its own database can never fall back to `.data`.
// - DISCFOLIO_NEXT_DIST_DIR gives browser-test servers their own build
//   directory, so they do not collide with a running `npm run dev`.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DISCFOLIO_NEXT_DIST_DIR = '.next-test';

// Test processes inherit the runner's directory; only the runner creates one.
// The runner always overrides DISCFOLIO_CONFIG_DIR, even when the shell sets
// it, because a shell value may point at real data.
if (!process.env.DISCFOLIO_TEST_CONFIG_DIR) {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-test-'));
    process.env.DISCFOLIO_TEST_CONFIG_DIR = directory;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.once('exit', () => {
        try {
            rmSync(directory, { recursive: true, force: true });
        } catch {
            // A database left open by a failed test can block removal on
            // Windows; the directory is in the system temp folder.
        }
    });
}
