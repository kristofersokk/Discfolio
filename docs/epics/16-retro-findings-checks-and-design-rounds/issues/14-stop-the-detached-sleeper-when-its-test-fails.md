# 14: Stop the detached sleeper when its test fails early

**Type:** implementation

**What to build:** Found in the epic 16 review: `tests/start-detached.test.ts` stops the detached sleeper in `finally` only when `pid.txt` exists. If an assertion fails before the sleeper writes it (for example the launcher does not return), cleanup removes the folder and the sleeper keeps running. Wait briefly for `pid.txt` in `finally` too, or have the sleeper exit on its own after a short time.

**Blocked by:** None

**Status:** resolved

- [ ] A failing `start-detached` test leaves no detached process running.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/03](../../26-tooling-and-test-hardening/issues/03-stop-the-detached-sleeper-when-its-test-fails.md). Resolved at triage.
