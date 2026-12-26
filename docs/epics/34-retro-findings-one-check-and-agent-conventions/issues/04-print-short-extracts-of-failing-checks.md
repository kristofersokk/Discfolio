# 04: Print short extracts of failing checks

**Type:** implementation

**What to build:** A failing check prints only enough to start on the problem. Today the runner limits the number of lines but not their length, and in epic 29 leftover build folders made format and lint print about 110 long lines into the coordinator's context. It prints fewer lines, cuts long ones, and says how many are left out and in which log. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** resolved

- [x] A failing check prints at most 20 lines of at most 200 characters each, then the number left out and the log's path.
- [x] For a failing test run, the names of the failing tests come before other lines, so that the limit does not hide them.
- [x] The log keeps the whole output.
- [x] Tested through the check runner's exported functions.

## Answer

`failureExtract` in `scripts/check-runner.mjs` makes what a failed check prints, and `scripts/check.mjs` calls it. It prints at most 20 lines, each at most 200 characters with its indent and ending in `…` when cut, then how many lines were left out and the log's path. Colour codes and blank lines are removed. The log is only read, so it keeps the whole output.

For `test`, the names of the failing tests in the runner's `failing tests:` summary come first, then the errors. A run cut short has no summary, so its `✖` and `not ok` lines come first, then lines with `Error`. A run with neither prints the start of its output instead of nothing.

The count left out is of the lines that explain the failure: for a test run, the passing tests' output before the summary is not counted.
