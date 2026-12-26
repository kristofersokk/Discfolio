# 09: Reset alert mode only for the chat that turned it on

**Type:** implementation

**What to build:** Since 25/01 the alert-mode flag lives in the shared git folder, so a SessionStart `startup` or `clear` anywhere in the repository (a second chat, a session in a worktree, `/clear` in another window, a headless `claude -p` run such as the one 25/06 used to record fixtures) turns alert mode off for every chat, and the coordinator silently loses its alerts (review finding L1 of epic 25). The docs now say so. Decide whether to keep that, or store the session id in the flag when `npm run alerts -- on` runs and have `--reset` clear it only for a matching `session_id` (or only on `startup`/`clear` from that session). The reset's log line (`reason=reset source=…`) already shows when this happens.

**Blocked by:** None

**Status:** resolved

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/08](../../26-tooling-and-test-hardening/issues/08-per-session-alert-mode.md). Resolved at triage.
