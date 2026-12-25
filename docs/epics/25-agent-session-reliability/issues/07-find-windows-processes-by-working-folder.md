# 07: Find Windows processes by working folder in worktree:clean

**Type:** implementation

**What to build:** `npm run worktree:clean` matches Windows processes by command line only, because `Win32_Process` has no working folder. A process started as `node server.js` from inside the worktree is missed, holds the folder open, and the removal then fails with EPERM (seen in the 25/03 probe). Find such processes another way (for example reading the process's current directory) and stop them too, or fail with a message naming the processes still holding the folder.

**Blocked by:** None

**Status:** needs-triage
