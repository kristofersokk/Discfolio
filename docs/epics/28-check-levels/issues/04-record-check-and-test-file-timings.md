# 04: Record check and test file timings

**Type:** implementation

**What to build:** Every `npm run check` run, at any level, writes a summary to `.scratch/check-logs/` with each check's result and seconds, and the test run records how long each test file took, by file name. Today `check.mjs` prints each check's seconds but keeps nothing, and the test log does not name the file each test belongs to, so timings had to be worked out from the log files' modification times. Ticket 01 uses the per-file timings to sort the app tests, and [epic 29](../../29-faster-full-check/spec.md) uses them to measure progress. From the retro of the check-levels planning session on 2026-12-26.

**Blocked by:** None

**Status:** resolved

- [x] A check run writes a summary file naming each check, its exit code and its seconds, replaced on every run.
- [x] A test run records each test file's duration by file name, such as with a reporter that names files.
- [x] The summary is tested through the check runner's exported functions, as `tests/check-runner.test.ts` does.
- [x] The workflow conventions say where the timings are, so that agents read them instead of the logs.

## Answer

- `check.mjs` writes `.scratch/check-logs/summary.json` through
  `writeSummary` in `scripts/check-runner.mjs`:
  `{ "checks": [{ "name", "exitCode", "seconds" } | { "name", "skipped": true }] }`.
  It is emptied when a run starts, so an interrupted run leaves no old results.
- `npm test` also runs `scripts/test-timings-reporter.mjs`, which writes
  `.scratch/check-logs/test-timings.json`:
  `[{ "file", "seconds", "passed" }]`, slowest first, rewritten after each
  file. The seconds cover the file's whole process. The spec reporter still
  prints the results. Any other test command (ticket 02's normal level) needs
  the same four reporter flags to record timings.
