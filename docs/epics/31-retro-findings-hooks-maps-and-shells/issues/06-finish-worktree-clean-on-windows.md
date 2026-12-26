# 06: Make worktree:clean finish on Windows

**Type:** implementation

**What to build:** One `npm run worktree:clean` call removes the worktree and its merged branch. In epics 29 and 30 it stopped halfway with EPERM in 4 of 12 cleanups, and three of those left a merged ticket branch that was deleted by hand. This ticket takes over [26/07](../../26-tooling-and-test-hardening/issues/07-stop-a-worktrees-demo-in-worktree-clean.md), with its follow-ups 25/07 and 25/11. See the [spec](../spec.md).

- Before removing, it stops the demo listed in the worktree's `.scratch/demo.json` record, along with its child processes. `npm run demo` starts Next with relative paths, so no command line names the worktree.
- An EPERM or EBUSY just after an agent finished is usually brief, so the folder removal is retried for longer than today's five quick tries.
- A removal that still fails names the processes found and says that a process started with relative paths, or a shell whose working folder is the worktree, may hold the folder. It does not read other processes' working folders with native calls.
- A rerun finishes a removal that stopped halfway, including the branch, although Git no longer lists the worktree.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] On a worktree with `npm run demo` running, the command stops the demo and removes the worktree (also meets 25/03's open demo criterion).
- [ ] An EPERM or EBUSY on the first attempts is retried, and the folder and the merged branch are removed; tested against a fixture.
- [ ] An EPERM that remains after the retries fails with a message naming the processes found and the two likely causes.
- [ ] After a removal that stopped halfway, running the command again removes the rest and deletes the merged branch; tested against a fixture.
- [ ] A cleanup run right after a subagent reports is tried for real, and the Answer records the result.

## Comments

2026-12-26, from the retro of epics 29 and 30: the four failures were 30-03,
30-check-a, 29-02 and 29-03. Three came right after the worktree's agent had
reported. No agent ever worked in 30-check-a, where only a test run had finished
minutes earlier. A second call shortly after always removed the folder. What
held it was not found.

2026-12-26, from the retro of epic 34: 5 of 8 cleanups stopped with EPERM
(34-01, 34-04, 34-05, 34-06 and 34-review), all right after the worktree's agent
had reported. A second call removed the folder each time but left the merged
branch, which was deleted by hand.
