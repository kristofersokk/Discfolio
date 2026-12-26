# 04: Keep the coordinator in the main folder

**Type:** implementation

**What to build:** The coordinating agent's commands always run where it means them to. The worktree part of the workflow conventions says the coordinator keeps its shell in the main folder and reaches worktrees with `git -C <path>` for git and `( cd <path> && … )` for other commands, since a bare `cd` in the Bash tool persists. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Workflow states the rule and the reason in the worktree part.
