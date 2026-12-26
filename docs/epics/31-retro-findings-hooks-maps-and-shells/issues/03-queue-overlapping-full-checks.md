# 03: Queue overlapping full checks

**Type:** implementation

**What to build:** Two full checks never run their tests at the same time on one machine. A check run that includes the `test` check takes a lock in the git common directory recording its process id and worktree. A second such run prints one line naming the worktree it waits for and starts when the lock is gone; a lock whose process no longer runs is taken over. The lock is removed when the run ends, also on failure or interrupt. The quick and normal levels and runs without `test` ignore it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A run with `test` waits for a live lock and prints the other run's worktree.
- [ ] A stale lock is taken over.
- [ ] The lock is removed after a passing, failing or interrupted run.
- [ ] Runs without `test` (quick, normal, named fast checks) do not wait.
- [ ] Tested through the check runner's exported functions with a temp lock directory.
