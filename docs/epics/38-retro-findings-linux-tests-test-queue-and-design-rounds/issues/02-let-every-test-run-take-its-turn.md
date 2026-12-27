# 02: Let every test run take its turn

**Type:** implementation

**What to build:** `npm test` and `npm run test:files` wait for a running full check or `test:linux`, and these wait for them, through `takeTurn` in `scripts/check-runner.mjs`. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] While another process holds the lock, a plain test run prints the `wait` line and starts when the lock is free. For an app test, the test build waits too.
- [x] The tests that the full check starts run without waiting for the check itself.
- [x] The lock is released when the tests pass, fail or are interrupted.
- [x] CI and `test:linux`, which run the same scripts, still work; the Answer records a real run of `test:linux`.
- [x] [Check levels](../../../conventions/implementer.md#check-levels) no longer tells agents to keep `npm test` away from a full check, and says that every test run queues by itself.

## Answer

`scripts/run-tests.mjs` takes the shared turn before it starts Node's test runner, so the test build of `npm test`, which is a global setup of that runner, waits too. The full check, `test:linux` and plain test runs now all call `takeSharedTurn` in `scripts/check-runner.mjs`.

A run that has the turn puts the id of its lock in `DISCFOLIO_TEST_TURN`, which the processes it starts inherit. A test run whose id is that of the current lock goes on without waiting. An id left over from an earlier turn matches no lock, so that run queues as usual.

On a signal, a test run stops its tests first and ends its turn when they have ended. It now does so for SIGHUP too. A run that is killed outright leaves a lock that the next run takes over, as before.

Seen failing first, in `tests/run-tests.test.ts`:

- "a run waits for the turn of another process before its build and tests": it printed no `wait` line.
- "a run whose tests fail ends its turn": it never had the turn.
- "the tests of a full check do not wait for the check itself": with the queue but without the id, it waited for the check until the time limit.
- "a run stopped by SIGINT", "SIGTERM" and "SIGHUP" (on Linux only, as Windows cannot send a signal to one process): the run did not hold the lock.

Real run of `npm run test:linux -- tests/run-tests.test.ts tests/full-check-turn.test.ts tests/linux-tests.test.ts` on 2026-12-27: 30 tests passed, none skipped. The full check passed on Windows, with its tests started inside its own turn. CI itself has not run yet.

A forced stop of `test:linux` leaves its folder behind in WSL; that is [08](./08-clean-up-linux-tests-that-were-stopped-by-force.md).
