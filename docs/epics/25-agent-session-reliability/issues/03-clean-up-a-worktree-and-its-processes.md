# 03: Clean up a worktree and its processes

**Type:** implementation

**What to build:** `npm run worktree:clean -- <name>` stops the processes whose command line or working folder is inside `.claude/worktrees/<name>` (such as a demo an agent left running), removes the worktree, falling back to deleting the folder when `git worktree remove` fails with "Invalid argument", prunes it and deletes its merged branch. Add to the conventions: the coordinating agent runs it after each merge, and implementers stop what they start before reporting.

**Blocked by:** None

**Status:** resolved

- [ ] The process matching and the removal fallback are tested against fixtures.
- [ ] Run on a worktree with a demo running, it stops the demo and leaves no folder, worktree entry or branch.
- [ ] The conventions have the rule.

## Answer

`npm run worktree:clean -- <name>` (`scripts/worktree-clean.mjs`) stops processes whose command line or working folder is inside `.claude/worktrees/<name>` (`taskkill /T` on Windows, so child processes go too), removes the worktree, falls back to deleting the folder when `git worktree remove` fails, prunes, and deletes the branch when it is an ancestor of `main` or of any local `integration/*` branch (so `git branch -d`'s "not fully merged" does not matter); otherwise it keeps the branch and says so. Fixture tests in `tests/worktree-clean.test.ts` cover process matching, the removal fallback and both branch outcomes against a real temporary repository. Manual run on a throwaway worktree with a node server listening on a free port, started with an absolute script path: it stopped the process, and folder, worktree entry, branch and listener were gone. Conventions have the rule. Limit: Windows process lists give no working folder, so a process started with a relative path is not found (filed as 07).
