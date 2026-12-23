# 03: Guard the main folder branch

**Type:** implementation

**What to build:** A Claude Code PreToolUse hook blocks `git checkout`, `git switch` and branch-creating commands that change the branch of the main repository folder, and tells the agent to use a worktree (see the conventions' worktree rule). Worktrees and file checkouts (`git checkout -- <path>`) are allowed.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Switching branches in the main folder is blocked with a pointer to the worktree rule.
- [ ] The same commands work in a worktree.
