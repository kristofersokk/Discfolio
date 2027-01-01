# 09: Remove what a stopped Linux test run left

**Type:** implementation

**What to build:** The fix for [38/08](../../38-retro-findings-linux-tests-test-queue-and-design-rounds/issues/08-clean-up-linux-tests-that-were-stopped-by-force.md). `npm run test:linux` removes the folders and processes that an earlier run left in WSL because it was stopped by force. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

Reproduced on 2026-12-28 by stopping a run during its install with `taskkill /T /F`. `scripts/linux-tests.sh` was gone within 3 seconds without having cleaned up, although it watches for the Windows side to end; `npm ci` still ran then and was gone after 15 seconds. The folders in `/tmp` and `/dev/shm` stayed, also after the next run. A stop while the tests run was not tried again; 38/08 saw test processes stay after one.

- [x] A run first removes the `discfolio-linux-…` folders in `/tmp` and `/dev/shm` of runs that have ended, and stops the processes still working in them.
- [x] A folder of a run that is still going is never removed, also when that run is from another worktree.
- [x] Checked by stopping a run by force during the install and during the tests, each followed by another run.
- [x] [Tests on Linux from Windows](../../../development.md#tests-on-linux-from-windows) says what happens after a forced stop.

## Answer

**Cause.** A forced stop on Windows gives the script in WSL two signals at almost the same moment: `HUP`, and `TERM` from its own watcher. Both ran `exit 143`, and when the second `exit` came inside the first, Bash ended without the clean-up. A trace of a stopped run showed both `exit 143` and nothing after them. It depends on timing: the same script cleaned up after one of the two stops of a real run.

**Decision.** `scripts/linux-tests.sh` now exits only once, so a forced stop cleans up by itself. In addition, each run starts by removing the `discfolio-linux-…` folders in `/tmp` and `/dev/shm`, and the processes whose working folder is in them, when no other `linux-tests.sh` runs in WSL. It prints what it removed. While another run goes, it waits up to 10 seconds, then keeps every folder and says so. This also protects runs of worktrees that still have the old script. Leftovers then stay until a later run, which is rare, because test runs queue.

**No automated test.** These stops were tried by hand on 2026-12-31:

| Stop                                                                                     | Left after the stop                                      | After the next run started         |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------- |
| Old script, `taskkill /T /F` during `npm ci` (then a harmless command instead of tests)  | both folders; `npm ci` gone within 4 seconds             | the new script removed both        |
| Old script, same stop during `demo-mode-startup.app.test.ts`, with a demo server running | nothing: this time the clean-up ran                      | –                                  |
| New script, same stop during that test                                                   | nothing after 3 and 20 seconds                           | nothing to remove                  |
| New script killed in WSL with `SIGKILL` during that test                                 | both folders; whether processes stayed was not looked at | removed both                       |
| New script, `taskkill /T /F` during `npm ci`                                             | nothing after 3 and 20 seconds                           | nothing to remove; that run passed |

Before the first removal, the leftover folders were listed: they held only the copy of the repository and Node.js's compile cache.

A copy of each version of the script, with other folder names and `sleep` instead of the install and tests, was used for the rest:

- `taskkill /T /F`: the old version left both folders in 6 of 6 stops, the new one in 0 of 5.
- Two detached processes, one in a leftover `/tmp` folder and one in `/dev/shm`, were stopped and their folders removed by the next run.
- A second run kept the folders and processes of one that was going, both of the new and of the old version. Two real runs at once, from two worktrees, were not tried.

`npm run test:linux` passed `linux-tests.test.ts`, `processes.test.ts` and `worktree-clean.test.ts`. No test was removed or weakened. The cherry-picked commit "Match the worktree list by branch, not by a short name" changes how `worktree-clean.test.ts` reads the worktree list, to end a flaky failure.
