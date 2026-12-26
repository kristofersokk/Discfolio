# 01: Match worktree folders exactly in worktree:clean

**Type:** implementation

**What to build:** The fix for [35/07](../../35-retro-findings-test-first-ci-and-conventions/issues/07-match-worktree-folders-exactly.md). `mentionsFolder` in `scripts/worktree-clean.mjs` finds the folder anywhere in a text and checks only the character after it, so `worktree:clean` can stop an unrelated process. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] In a command line, the folder matches only at the start or after whitespace, a quote, `=` or a similar delimiter: `/mnt/backup/repo/.claude/worktrees/25-03/x` does not match `/repo/.claude/worktrees/25-03`.
- [ ] A working folder matches only when it is the folder or inside it, after Linux's ` (deleted)` suffix is removed: `25-03 (copy)` does not match `25-03`.
- [ ] Both cases are tested, and the existing matches still work, Git Bash drive paths included.
