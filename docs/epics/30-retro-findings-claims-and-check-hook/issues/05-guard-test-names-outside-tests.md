# 05: Guard test names outside tests

**Type:** implementation

**What to build:** `npm run apptest:check` reports any tracked file outside `tests/` that Node's default test patterns match, because `npm test` runs it as a test. In 28/04 the new script `scripts/test-timings-reporter.mjs` matched `test-*.mjs` and ran as a test file; only the file count gave it away. The guard scans `tests/` alone, so it would miss the same mistake today. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A file such as `scripts/test-example.mjs` fails the guard with a message that says `npm test` runs it and to rename it.
- [ ] Files that Node's default patterns do not match, and ignored folders such as `node_modules` and `.next`, are not reported.
- [ ] The guard passes on the current tree.
- [ ] Tested with fixtures in `tests/apptest-check.test.ts`.
