# 07: Stop a worktree's demo in worktree:clean

**Type:** implementation

**What to build:** The fix for [25/07](../../25-agent-session-reliability/issues/07-find-windows-processes-by-working-folder.md). `npm run demo` in a worktree runs Next inside `scripts/browser-test-server.mjs` with relative paths, so no process's command line names the worktree. `worktree:clean` misses it, and the removal fails with EPERM. Before removing, stop the demo listed in the worktree's `.scratch/demo.json` record, along with its child processes. If the removal still fails with EPERM, fail with a message that names the processes found and says that a process started with relative paths may still be holding the folder. Do not read other processes' working folders with native calls. Also the work of [25/11](../../25-agent-session-reliability/issues/11-retry-worktree-removal-on-eperm.md): an EPERM or EBUSY just after the worktree's agent finished is usually brief, so retry the folder removal a few times with a short wait before failing.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `npm run worktree:clean` on a worktree with `npm run demo` running stops the demo and removes the worktree (also meets 25/03's open demo criterion).
- [ ] An EPERM or EBUSY on the first removal attempt is retried, and the folder is removed; tested against a fixture.
- [ ] An EPERM that remains after the retries fails with a message naming the processes found.
- [ ] After a removal that failed halfway, running the command again removes the rest of the folder and deletes the merged branch, although Git no longer lists the worktree; tested against a fixture.

## Comments

2026-12-26, from the retro of epic 28: `worktree:clean -- 28-02` failed with
EPERM after Git had dropped the worktree, leaving part of the folder and its
merged branch. The command reads the branch from `git worktree list`, so a
rerun would have left the branch behind. What held the file was not found.
