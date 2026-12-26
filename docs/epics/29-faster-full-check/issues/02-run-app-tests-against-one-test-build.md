# 02: Run app tests against one test build

**Type:** implementation

**What to build:** `npm test` compiles the app once instead of once per app test file. A Node test global setup builds `.builds/test` with `next build` on every run, and app tests start a production server on it, each with its own port, config directory and mock catalog and artwork URLs. The component gallery test's production check uses this build instead of its own. The tests that need dev mode (the component gallery browser test and the demo mode tests) keep `next dev` with their own build names. The normal check level runs its tests without the global setup. See the [spec](../spec.md).

Before building, compare epic 28's per-file timings (28/04) with the 5-minute target. If the target cannot be reached even with 03, report why in the Answer and stop for the user to revisit it.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] `npm test` builds `.builds/test` once per run, before any test file starts; the normal level does not build it.
- [ ] Every app test except the dev-mode ones runs against a production server on the test build and passes.
- [ ] No per-file setting (port, config directory, catalog and artwork URLs) is fixed at build time; the Answer says how this was checked.
- [ ] The component gallery and demo mode tests still run on `next dev`, each with its own build name.
- [ ] The code conventions' app test rules say that app tests use the shared test build, and when a test may use `next dev` instead.
- [ ] The Answer records `npm test`'s time against epic 28's baseline.

## Comments

2026-12-26, from the epic 28 review: `test:normal` is `npm test -- <pattern>`
and `tests/check-runner.test.ts` requires that form, so the global setup build
would also run in the normal level unless the script and that test change with
it. The app-test guard's starters (`scripts/apptest-check.mjs`) may need the
new way of starting the server.
