# 04: Guard subshells and env prefixes in the branch guard

**Type:** implementation

**What to build:** The fix for [16/15](../../16-retro-findings-checks-and-design-rounds/issues/15-guard-subshells-and-env-prefixes.md). `scripts/branch-guard.mjs` does not see `(git checkout x)`, `(cd /repo && git switch x)`, `env VAR=1 git checkout x` or `VAR=1 git checkout x`, so these switch the main folder's branch unblocked. Strip leading `(`, `env` and `NAME=value` words from each segment before reading it, in a form 08 can reuse.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Subshell and env-prefixed branch switches in the main folder are blocked; the same commands in a worktree are allowed.
