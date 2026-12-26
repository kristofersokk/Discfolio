// Preloaded by `npm test` (node --import) in the test runner and in every test
// process. It keeps tests away from the developer's local state and from each
// other: DISCFOLIO_CONFIG_DIR points at a throwaway directory of the process's
// own, so a test that does not set up its own database can never fall back to
// `.data` or share a database with a test file running beside it.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMainThread } from 'node:worker_threads';

// Always overrides an inherited value: it is the runner's directory, or one from
// the shell, which may point at real data. Worker threads keep their process's.
if (isMainThread) {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-test-'));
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
