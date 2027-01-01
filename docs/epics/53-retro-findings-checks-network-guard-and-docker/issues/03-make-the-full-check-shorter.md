# 03: Make the full check shorter

**Type:** implementation

**What to build:** A full check that ends before the limit of about 180 seconds on a subagent's foreground command, on a computer with 16 cores and nothing else running. See the [spec](../spec.md).

Measured on `main` on 2027-01-02 with 16 cores, one run each: the tests took 229 s with six files at once and 179 s with ten, and all passed. The 153 files add up to 1,223 s, so the limit of six sets the time, unlike when [29/03](../../29-faster-full-check/issues/03-run-test-files-in-parallel.md) chose it. The longest file is `tests/browser.app.test.ts` with 104 s and 4,367 lines, of which one test takes 93 s. `tests/artist-browser.app.test.ts` and `tests/demo-page-browser.app.test.ts` follow with 67 to 68 s.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `tests/browser.app.test.ts` is split into files by what they test, and its long test into tests that do not depend on each other. Every assertion is kept, and the Answer says where each part went.
- [ ] `MOST_BY_DEFAULT` in `scripts/run-tests.mjs` is chosen from at least three runs for each number tried. Computers with fewer cores keep half of them free, and no test fails in any of the runs with the chosen number.
- [ ] The full check takes less than 170 seconds, or the Answer says what stands in the way and what the time is now.
- [ ] The texts that give the old reason or time are right again: the comment in `scripts/run-tests.mjs`, [Always](../../../conventions/always.md), [Check levels](../../../conventions/implementer.md#check-levels) and `docs/development.md`.
