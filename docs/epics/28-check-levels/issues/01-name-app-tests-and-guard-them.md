# 01: Name app tests and guard their names

**Type:** implementation

**What to build:** Every test file that starts the real app, a demo, a browser or a build ends in `.app.test.ts`, and a new guard check (`npm run apptest:check` or a similar name beside `windowshide:check`) fails in both directions: a test file that starts one of them without the `.app` ending, and an `.app.test.ts` file that starts none. Use the per-file timings from 04 first to confirm which ones are app tests; a file that only spawns small scripts, git or node for a fast check stays a normal test. Add the guard to the fast checks of `npm run check`. See the [spec](../spec.md).

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] Every test file that starts a browser, the app, a demo or a build ends in `.app.test.ts`, confirmed by per-file timings listed in the Answer.
- [ ] The guard fails on an unmarked file that starts one of them, and on an `.app.test.ts` file that starts none, naming the file and the reason.
- [ ] The guard passes on a file that spawns only a small script.
- [ ] The guard runs as a fast check in `npm run check`.
- [ ] Tests for the guard use fixtures, as `tests/windowshide-check.test.ts` does.
- [ ] `npm test` still runs every test file, and the full check passes.
