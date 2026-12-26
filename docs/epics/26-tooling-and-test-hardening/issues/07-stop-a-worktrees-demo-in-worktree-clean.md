# 07: Stop a worktree's demo in worktree:clean

**Type:** implementation

**What to build:** The fix for [25/07](../../25-agent-session-reliability/issues/07-find-windows-processes-by-working-folder.md). `npm run demo` in a worktree runs Next inside `scripts/browser-test-server.mjs` with relative paths, so no process's command line names the worktree. `worktree:clean` misses it, and the removal fails with EPERM. Before removing, stop the demo listed in the worktree's `.scratch/demo.json` record, along with its child processes. If the removal still fails with EPERM, fail with a message that names the processes found and says that a process started with relative paths may still be holding the folder. Do not read other processes' working folders with native calls.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `npm run worktree:clean` on a worktree with `npm run demo` running stops the demo and removes the worktree (also meets 25/03's open demo criterion).
- [ ] An EPERM that remains fails with a message naming the processes found.
