# 15: Guard subshells and env prefixes in the branch guard

**Type:** implementation

**What to build:** Found in the epic 16 review: `scripts/branch-guard.mjs` does not see `(git checkout x)`, `(cd /repo && git switch x)` or `env VAR=1 git checkout x` / `VAR=1 git checkout x`, so these switch the main folder's branch unblocked. Strip leading `(`, `env` and `NAME=value` words before reading a segment.

**Blocked by:** None

**Status:** resolved

- [ ] Subshell and env-prefixed branch switches in the main folder are blocked; the same commands in a worktree are allowed.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/04](../../26-tooling-and-test-hardening/issues/04-guard-subshells-and-env-prefixes.md). Resolved at triage.
