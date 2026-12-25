# 03: Clean up a worktree and its processes

**Type:** implementation

**What to build:** `npm run worktree:clean -- <name>` stops the processes whose command line or working folder is inside `.claude/worktrees/<name>` (such as a demo an agent left running), removes the worktree, falling back to deleting the folder when `git worktree remove` fails with "Invalid argument", prunes it and deletes its merged branch. Add to the conventions: the coordinating agent runs it after each merge, and implementers stop what they start before reporting.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The process matching and the removal fallback are tested against fixtures.
- [ ] Run on a worktree with a demo running, it stops the demo and leaves no folder, worktree entry or branch.
- [ ] The conventions have the rule.
