# 02: Add the quick and normal check levels

**Type:** implementation

**What to build:** `npm run check:quick` runs the fast checks, including the app-test guard from 01, in about 5 seconds. `npm run check:normal` runs quick, every test file that is not an app test, `build` and `test:standalone`, and warns when it takes longer than 5 minutes. `npm run check` stays the full level, unchanged. All three print one line per check and keep their logs in `.scratch/check-logs/`, and naming checks on the command line keeps working. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] `npm run check:quick` runs only the fast checks and passes in seconds.
- [ ] `npm run check:normal` runs quick, the non-app tests, `build` and `test:standalone`; its real time is recorded in the Answer.
- [ ] A failing fast check skips the slower checks in the normal level, as in the full level.
- [ ] The normal level prints a warning naming unmarked app tests as the likely cause when it takes longer than 5 minutes, tested with an injected duration.
- [ ] `npm run check` and `npm test` behave as before.
- [ ] Level selection is tested through the check runner's exported functions, as `tests/check-runner.test.ts` does.
