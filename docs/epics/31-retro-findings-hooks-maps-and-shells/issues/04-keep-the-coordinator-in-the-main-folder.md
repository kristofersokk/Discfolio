# 04: Keep the coordinator in the main folder

**Type:** implementation

**What to build:** The coordinating agent's commands always run where it means them to. The [Worktrees](../../../conventions/coordinator.md#worktrees) section of the coordinator conventions says the coordinator keeps its shell in the main folder and reaches worktrees with `git -C <path>` for git and `( cd <path> && … )` for other commands, since a bare `cd` in the Bash tool persists. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The Worktrees section states the rule and the reason.

## Answer

The existing bullet in Worktrees of the coordinator conventions now states the rule, with `git -C` and subshells, and the reason.
