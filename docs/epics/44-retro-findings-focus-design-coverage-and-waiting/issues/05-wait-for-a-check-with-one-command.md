# 05: Wait for a check with one command

**Type:** implementation

**What to build:** A command that waits for a check or test run that was moved to the background and prints only its result, in place of the polling loop in [Check levels](../../../conventions/implementer.md#check-levels). See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The command waits for the run of the current worktree, whether it is queued or running. It covers `npm run check`, `npm test`, `npm run test:files` and `npm run test:linux`.
- [x] It ends with the result: passed, or failed with the names of what failed and where the log is. Its exit code tells passed, failed and still running apart.
- [x] It returns before the limit of about 180 seconds on a subagent's foreground command. When the run has not finished, it says in one line whether the run is queued or running and that the command can be run again.
- [x] A run that was killed is reported as broken off, not waited for. The result of an earlier run is never reported as that of the current one.
- [x] [Check levels](../../../conventions/implementer.md#check-levels) names the command in place of the loop and its `grep` patterns.

## Answer

`npm run check:wait` (`scripts/check-wait.mjs`) waits for the run of its worktree and prints only the result. It exits with 0 for passed, 1 for failed, 2 for still queued or running, and 3 for broken off or no recorded run. It returns after at most about 150 seconds.

- **Records:** each run writes a file in `.scratch/check-logs/runs/` when it starts, when its turn comes and when it ends (`scripts/run-record.mjs`). A new run removes the records of runs that have ended, so an earlier result cannot be taken for the current one. Runs that overlapped are each reported, and one failure decides the exit code.
- **Just started:** when no run goes on, the command looks for 3 seconds for one that was started together with it. Each result says how long ago it ended.
- **Broken off:** a run without a result whose process is gone, also when the system gave its process id to a newer process, or one stopped by a signal.
- **Not recorded:** runs of only fast checks, because Git hooks run them, and test runs started by another run.
- **Logs:** `npm test` and `npm run test:files` now also write `test-run.log`, and `npm run test:linux` writes `test-linux.log`, both in `.scratch/check-logs/`. A test run stopped by a signal now exits with that signal's code, such as 143, instead of 1.

The full check also failed in `moved-release-browser.app.test.ts`, and in at least 2 of 6 reruns. Since [02](./02-keep-the-focus-on-a-pending-button.md), "Move here" still has the focus when it is removed, and Base UI then focuses the dialog in the next frame, sometimes after the app had moved the focus to the Release's choice. `moved-release.tsx` now sets the focus once more after that frame.

Tests seen failing first:

- `check-wait.test.ts` (new) ran against a stub of the command: 11 tests failed, most on its exit code `-1`. Its two signal tests run only on Linux and were first run with the finished code.
- `moved-release-browser.app.test.ts`: "the collection dialog moves a wish at once and keeps its unsaved choices" timed out waiting for the focus on the choice. It then passed in 7 runs in a row and in the full check.

No test or assertion was removed or weakened.

The epic's review found four flaws, all fixed after it. Each has a test in `check-wait.test.ts` that failed first:

- `npm run test:linux -- --changed` without any changed test was reported only as "passed (0s)". The record now has a note, which is printed after the result.
- A damaged line in a record stopped every later `npm run check` with a `SyntaxError`. Such a record now counts as none.
- An error of `check:wait` itself, such as when the processes cannot be listed, ended with 1, the code of a failed run. It now ends with 3 and prints the error.
- Every recorded test run printed a `MaxListenersExceededWarning` of Node.js's own stream, because it had three reporters. `scripts/log-reporter.mjs` now writes the log and records the timings, so there are two. Such a warning of a test is still printed.
