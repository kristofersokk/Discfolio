# 15: Guard subshells and env prefixes in the branch guard

**Type:** implementation

**What to build:** Found in the epic 16 review: `scripts/branch-guard.mjs` does not see `(git checkout x)`, `(cd /repo && git switch x)` or `env VAR=1 git checkout x` / `VAR=1 git checkout x`, so these switch the main folder's branch unblocked. Strip leading `(`, `env` and `NAME=value` words before reading a segment.

**Blocked by:** None

**Status:** needs-triage

- [ ] Subshell and env-prefixed branch switches in the main folder are blocked; the same commands in a worktree are allowed.
