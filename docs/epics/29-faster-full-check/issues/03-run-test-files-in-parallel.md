# 03: Run test files in parallel

**Type:** implementation

**What to build:** `npm test` and the normal check level run test files in parallel, up to half the available cores by default (at least 1, at most 6), and `DISCFOLIO_TEST_CONCURRENCY` changes the limit. Each test process creates its own temporary config directory instead of inheriting the runner's, so parallel files never share a database. The full check finishes in under 5 minutes on the user's machine. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** resolved

- [x] The concurrency default and the `DISCFOLIO_TEST_CONCURRENCY` override are tested through an exported function with injected core counts and environment.
- [x] Two test processes get different config directories, and each is removed when its process exits.
- [x] Every test passes in parallel in three full runs in a row, with no new flaky test.
- [x] The development docs describe the limit and its variable.
- [x] One full `npm run check` passes in under 5 minutes; the Answer records its time and the test step's time.
- [x] The app tests are searched for short waits followed by a click or other action, and each one that depends on timing is fixed.
- [x] The Answer gives the measurements behind the default limit, and the time of a full run before this ticket.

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

## Answer

`npm test` and `npm run test:files` now go through `scripts/run-tests.mjs`, which runs half the cores' number of test files at once, at most six. `DISCFOLIO_TEST_CONCURRENCY` sets another number, and a value that is not a whole number of at least 1 is refused. The full check takes about 2 minutes, down from 746 s before the epic.

**Times** (16 logical cores, `npm test` with its build):

| Files at once  | Seconds       | Result                          |
| -------------- | ------------- | ------------------------------- |
| 1 (before, 02) | 445           | passed                          |
| 4              | 128           | passed                          |
| 6              | 104           | passed                          |
| 8              | 110, then 101 | one failure, passed after a fix |
| 12             | 101           | passed                          |

**Why six, not half the cores (8):** `browser.app.test.ts` alone takes about 91 s, so more than six files at once save nothing and only add load beside the user's own work. The spec and docs say so. To go faster, split that file.

**Three runs in a row** at the default: the full check (117 s, of which `npm test` 102 s), then `npm test` in 100 s and 102 s, all 418 tests passing. An earlier streak passed twice (full check 122 s, test step 105 s) and failed on its third run, in `artist-browser.app.test.ts`; the count restarted after the fix. The normal level took 70 s (test step 54 s).

**Failures found, all in the tests:**

- `browser.app`: a step made the next catalog request fail, but a request left over from the previous search could take the failure. A 4.5 s wait had hidden it. It now waits for the searches to finish, and only the artist search can fail.
- `artist-browser`: a click during a view transition lands on the transition's overlay, so Playwright scrolls to find another place, and the page rightly remembers that position. A 200 ms wait had mostly hidden it, and replacing that wait in this ticket exposed it. The click now waits for the transition to end (`tests/support/transition-done.ts`).

**Search for short waits:** debounce checks now measure on the page's own clock (`tests/support/request-delay.ts`), stale responses and the replacement artwork in `artwork-transition-browser.app` (held for a fixed 900 ms until the epic's review) are held by a promise instead of a delay, and 2-second limits on waits for a state are gone. Three fixed waits stay, one in `browser.app` and two in `releases-list-browser`: they check that no further request comes, so a slow machine cannot make them fail. Two checks that catalog requests are at least 950 ms apart still use the time the mock catalog received them, with 50 ms to spare; they never failed here.

**Shared state:** the demo record is named after the build, so `npm run demo` keeps `.scratch/demo.json` and each demo test has its own. Each test process has its own config directory, removed when it exits.
