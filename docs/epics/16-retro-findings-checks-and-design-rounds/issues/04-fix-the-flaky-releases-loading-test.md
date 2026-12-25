# 04: Fix the flaky releases-loading test

**Type:** implementation

**What to build:** The `releases-loading` browser test failed once during 15/02 and passed on rerun. Find the timing dependence and remove it.

**Blocked by:** None

**Status:** resolved

- [x] The cause is recorded in the Answer.
- [x] The test passes in 20 repeated runs of its file.

## Answer

- **Cause.** 15/02 added Release covers (`ReleaseArtwork`) to the exact Release picker. Each cover shows its own `Skeleton` until its `/api/releases/<id>/artwork` request settles. "the Release picker shows skeleton rows while the Releases load" then checked that no visible `[data-slot="skeleton"]` was left in the picker right after the first checkbox appeared, so it also counted the cover skeletons and passed only when every cover had settled first. Holding the artwork responses with that old check fails every time (4 cover skeletons left).
- The epic 15 review fixes (672897d) had already narrowed the check to the picker's own `.release-picker-skeleton`, which made the race unlikely but left the test running alongside the covers' timing.
- **Fix.** The test now holds the artwork responses while the picker's Releases load, checks that cover skeletons are showing while the row skeletons are gone and `aria-busy` is cleared, then releases the covers. The check no longer depends on how fast the covers arrive.
- The other checks in the file were reviewed for the same pattern: each "none left" check runs in the same React render as the element it waits for, and the "at least N" checks only grow when covers or artwork add skeletons.
- **Stability.** The file passed 3 of 3 runs with 14 CPU-burning workers alongside, and 20 of 20 runs after the fix.
- Follow-up: [12](./12-scope-page-wide-skeleton-counts.md) for page-wide skeleton counts in `tests/browser.test.ts`.
