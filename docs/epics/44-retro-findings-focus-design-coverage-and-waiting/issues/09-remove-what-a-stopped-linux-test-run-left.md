# 09: Remove what a stopped Linux test run left

**Type:** implementation

**What to build:** The fix for [38/08](../../38-retro-findings-linux-tests-test-queue-and-design-rounds/issues/08-clean-up-linux-tests-that-were-stopped-by-force.md). `npm run test:linux` removes the folders and processes that an earlier run left in WSL because it was stopped by force. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

Reproduced on 2026-12-28 by stopping a run during its install with `taskkill /T /F`. `scripts/linux-tests.sh` was gone within 3 seconds without having cleaned up, although it watches for the Windows side to end; `npm ci` still ran then and was gone after 15 seconds. The folders in `/tmp` and `/dev/shm` stayed, also after the next run. A stop while the tests run was not tried again; 38/08 saw test processes stay after one.

- [ ] A run first removes the `discfolio-linux-…` folders in `/tmp` and `/dev/shm` of runs that have ended, and stops the processes still working in them.
- [ ] A folder of a run that is still going is never removed, also when that run is from another worktree.
- [ ] Checked by stopping a run by force during the install and during the tests, each followed by another run.
- [ ] [Tests on Linux from Windows](../../../development.md#tests-on-linux-from-windows) says what happens after a forced stop.
