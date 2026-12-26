# 03: Stop the detached sleeper when its test fails early

**Type:** implementation

**What to build:** The fix for [16/14](../../16-retro-findings-checks-and-design-rounds/issues/14-stop-the-detached-sleeper-when-its-test-fails.md). `tests/start-detached.test.ts` stops the detached sleeper in `finally` only when `pid.txt` exists, so an assertion that fails before the sleeper writes it leaves the sleeper running. Wait briefly for `pid.txt` in `finally` too, or have the sleeper exit on its own after a short time.

**Blocked by:** None

**Status:** resolved

- [x] A failing `start-detached` test leaves no detached process running.

## Answer

A failing test now leaves no detached process, in `tests/start-detached.test.ts` and in `tests/shot-demo-start.test.ts`.

- **Sleeper.** The launcher records the id that `startDetached` returns, and `finally` waits for it before it stops the sleeper, so it does not matter whether `pid.txt` exists yet. The sleeper also exits after a minute, in case the test run itself is cut off.
- **Shot test.** The shot starts its demo detached, where the test cannot stop it, so the stand-in demo now keeps running only when the test starts it itself.
- **A second gap there.** When the 30-second limit killed the shot, the wait for its output looped until Node ran out of memory, so no cleanup ran. It now ends on a signal too.

Shown by failing the tests early on purpose, with the sleeper writing its id 3 seconds late:

- Before the fix, failing `start-detached` after the launcher returned left `node sleeper.mjs` running. After the fix, failing there or before the launcher ran left no process.
- Before the fix, dropping the recorded demo in the shot test left the shot's `cmd` and `node demo-mode.mjs` running and the test file crashed out of memory. After the fix it failed in under a second and left no process.

The POSIX branch was not run, since the work was done on Windows.
