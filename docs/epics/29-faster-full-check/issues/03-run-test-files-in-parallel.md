# 03: Run test files in parallel

**Type:** implementation

**What to build:** `npm test` and the normal check level run test files in parallel, up to half the available cores by default (at least 1), and `DISCFOLIO_TEST_CONCURRENCY` changes the limit. Each test process creates its own temporary config directory instead of inheriting the runner's, so parallel files never share a database. The full check finishes in under 5 minutes on the user's machine. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The concurrency default and the `DISCFOLIO_TEST_CONCURRENCY` override are tested through an exported function with injected core counts and environment.
- [ ] Two test processes get different config directories, and each is removed when its process exits.
- [ ] Every test passes in parallel in three full runs in a row, with no new flaky test.
- [ ] The development docs describe the limit and its variable.
- [ ] One full `npm run check` passes in under 5 minutes; the Answer records its time and the test step's time.
