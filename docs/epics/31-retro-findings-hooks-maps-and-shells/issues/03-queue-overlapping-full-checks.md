# 03: Queue overlapping full checks

**Type:** implementation

**What to build:** Two full checks never run their tests at the same time on one machine. A check run that includes the `test` check takes a lock in the git common directory recording its process id and worktree. A second such run prints one line naming the worktree it waits for and starts when the lock is gone; a lock whose process no longer runs is taken over. The lock is removed when the run ends, also on failure or interrupt. The quick level and runs without `test` ignore it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A run with `test` waits for a live lock and prints the other run's worktree.
- [x] A stale lock is taken over.
- [x] The lock is removed after a passing, failing or interrupted run.
- [x] Runs without `test` (quick, named fast checks) do not wait.
- [x] Tested through the check runner's exported functions with a temp lock directory.

## Answer

`takeTurn` in `scripts/check-runner.mjs` waits for and takes the turn, and `scripts/check.mjs` calls it before its first check when the run includes `test`. The lock, `full-check.lock` in the git common directory, is handled by `scripts/lock-file.mjs`.

- A lock is written to a draft file and hard-linked into place, so taking it is atomic and nobody reads a half-written one.
- A stale lock is removed only by the holder of a takeover lock named after that very lock, so a run that read it earlier cannot remove its successor. A takeover lock left by a crash is taken over the same way.
- The takeover deletes the stale lock instead of renaming over it: on Windows some of the files refused that rename for good, found by a stress run of 12 processes.
- A run removes a lock only when the text, with its unique id, is its own. This happens on exit, `SIGINT`, `SIGTERM` and `SIGHUP`. A run killed outright leaves a stale lock.
- The time spent waiting does not count towards the 5-minute warning.
- Turns are not first come, first served. If the system gives a dead run's process id to another process, the lock looks live until it is deleted by hand; the printed line names the process, and [Check levels](../../../conventions/implementer.md#check-levels) says what to do.
