# 02: Let every test run take its turn

**Type:** implementation

**What to build:** `npm test` and `npm run test:files` wait for a running full check or `test:linux`, and these wait for them, through `takeTurn` in `scripts/check-runner.mjs`. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] While another process holds the lock, a plain test run prints the `wait` line and starts when the lock is free. For an app test, the test build waits too.
- [ ] The tests that the full check starts run without waiting for the check itself.
- [ ] The lock is released when the tests pass, fail or are interrupted.
- [ ] CI and `test:linux`, which run the same scripts, still work; the Answer records a real run of `test:linux`.
- [ ] [Check levels](../../../conventions/implementer.md#check-levels) no longer tells agents to keep `npm test` away from a full check, and says that every test run queues by itself.
