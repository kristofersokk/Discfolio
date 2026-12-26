# 11: Retry worktree removal on EPERM

**Type:** implementation

**What to build:** `npm run worktree:clean` failed with `EPERM, Permission denied` on the worktree folder three times in epic 19 (19-01, 19-03, and once right after an agent stopped), each time just after the worktree's agent finished, and succeeded when run again a few seconds later. Retry the folder removal a few times with a short wait on EPERM/EBUSY before giving up.

**Blocked by:** None

**Status:** resolved

- [ ] An EPERM on the first removal attempt is retried and the folder is removed; tested against a fixture.

## Comments

2026-12-26: Decided in the retro triage; replaced by [26/07](../../26-tooling-and-test-hardening/issues/07-stop-a-worktrees-demo-in-worktree-clean.md). Resolved at triage.
