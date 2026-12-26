# 07: Find Windows processes by working folder in worktree:clean

**Type:** implementation

**What to build:** `npm run worktree:clean` matches Windows processes by command line only, because `Win32_Process` has no working folder. A process started as `node server.js` from inside the worktree is missed, holds the folder open, and the removal then fails with EPERM (seen in the 25/03 probe). Find such processes another way (for example reading the process's current directory) and stop them too, or fail with a message naming the processes still holding the folder.

The motivating case is `npm run demo` in a worktree (review finding M3 of epic 25): it starts `node scripts/demo-mode.mjs`, which spawns `node scripts/browser-test-server.mjs` with `cwd` set to the worktree, both with relative paths, and Next runs inside that server as a library, so no process's command line mentions the folder. The demo keeps running, `git worktree remove` and the `rmSync` fallback fail with EPERM, and `cleanWorktree` throws before the prune and branch steps. Verify the fix by running `worktree:clean` on a worktree with `npm run demo` running; that also meets 03's open demo criterion.

**Blocked by:** None

**Status:** resolved

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/07](../../26-tooling-and-test-hardening/issues/07-stop-a-worktrees-demo-in-worktree-clean.md). Resolved at triage.
