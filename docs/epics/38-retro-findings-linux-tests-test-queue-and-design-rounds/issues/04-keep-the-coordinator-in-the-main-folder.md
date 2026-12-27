# 04: Keep the coordinator in the main folder

**Type:** implementation

**What to build:** `scripts/branch-guard.mjs` refuses a coordinator's command that would leave its shell in a worktree, such as a bare `cd .claude/worktrees/23-01 && git status`, and names the forms to use instead: `git -C <path>` and `( cd <path> && … )`. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The Answer records what the PreToolUse input of a subagent's Bash call has that the coordinator's lacks, from a real recording, and a scrubbed fixture of it is in `tests/fixtures/hook-input/`. If nothing tells them apart, the ticket becomes `needs-info` with that finding, and nothing else is built.
- [ ] In the main session, a Bash or PowerShell command that ends inside a worktree under `.claude/worktrees/` is refused with the message above.
- [ ] Allowed: a `cd` in a subshell, a command that returns to the main folder, any command of a subagent, and any command of a session that was started in a worktree.
- [ ] The guard is tried once in a real session, with a subagent, and the Answer records it.
- [ ] [Worktrees](../../../conventions/coordinator.md#worktrees) mentions the guard.
