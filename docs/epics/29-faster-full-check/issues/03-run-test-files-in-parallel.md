# 03: Run test files in parallel

**Type:** implementation

**What to build:** `npm test` and the normal check level run test files in parallel, up to half the available cores by default (at least 1), and `DISCFOLIO_TEST_CONCURRENCY` changes the limit. Each test process creates its own temporary config directory instead of inheriting the runner's, so parallel files never share a database. The full check finishes in under 5 minutes on the user's machine. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The concurrency default and the `DISCFOLIO_TEST_CONCURRENCY` override are tested through an exported function with injected core counts and environment.
- [ ] Two test processes get different config directories, and each is removed when its process exits.
- [ ] Every test passes in parallel in three full runs in a row, with no new flaky test.
- [ ] The development docs describe the limit and its variable.
- [ ] One full `npm run check` passes in under 5 minutes; the Answer records its time and the test step's time.
- [ ] The app tests are searched for short waits followed by a click or other action, and each one that depends on timing is fixed.
- [ ] The Answer gives the measurements behind the default limit, and the time of a full run before this ticket.

## Comments

2026-12-26, from the retro of epic 28: that epic's full checks were split into
groups of test files, each in its own worktree and still on `next dev`. Three
groups at once passed all three times, in under 6 minutes. The one run with four
failed in `browser.app.test.ts`: a helper gave a dialog 500 ms to close, then
clicked its Close button while the dialog was going away (fixed in epic 28).
Half the cores is 8 files at once here, so choose the default by measuring
rather than taking it as given. If fewer files pass more reliably, use that
number and update the spec. A plain `npm run check` has not been timed since
epic 28, which made six test files much faster, so time one before starting.

2026-12-26, from 02: the four test files that start `scripts/demo-mode.mjs`
have their own build folders but still share the demo record
`.scratch/demo.json`. A second demo started in the same checkout sees the
first one there and exits, so these files fail when they run at the same
time until each demo has its own record. The concurrency flag is now in the
`test:files` script, which `npm test` and `test:normal` both run. The ten app
test files on the shared test build ran four at a time in 100 s; the two
failures were test races, fixed in 02.
