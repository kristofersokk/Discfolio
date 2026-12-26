# 03: Stop the detached sleeper when its test fails early

**Type:** implementation

**What to build:** The fix for [16/14](../../16-retro-findings-checks-and-design-rounds/issues/14-stop-the-detached-sleeper-when-its-test-fails.md). `tests/start-detached.test.ts` stops the detached sleeper in `finally` only when `pid.txt` exists, so an assertion that fails before the sleeper writes it leaves the sleeper running. Wait briefly for `pid.txt` in `finally` too, or have the sleeper exit on its own after a short time.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A failing `start-detached` test leaves no detached process running.
