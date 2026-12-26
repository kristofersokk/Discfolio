# 05: Guard test names outside tests

**Type:** implementation

**What to build:** `npm run apptest:check` reports any tracked file outside `tests/` that Node's default test patterns match, because `npm test` runs it as a test. In 28/04 the new script `scripts/test-timings-reporter.mjs` matched `test-*.mjs` and ran as a test file; only the file count gave it away. The guard scans `tests/` alone, so it would miss the same mistake today. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A file such as `scripts/test-example.mjs` fails the guard with a message that says `npm test` runs it and to rename it.
- [x] Files that Node's default patterns do not match, and ignored folders such as `node_modules` and `.next`, are not reported.
- [x] The guard passes on the current tree.
- [x] Tested with fixtures in `tests/apptest-check.test.ts`.

## Answer

`npm run apptest:check` now also reports each tracked file outside `tests/`
that `npm test` would run, through `scanOutsideTests` in
`scripts/apptest-check.mjs`. It matches Node 26.15.1's default pattern
(`kDefaultPattern`) with `path.matchesGlob` and leaves out `node_modules`,
as Node does. In a fixture folder on Windows, that matched exactly the files
`node --test` ran. The same pattern replaces the hand-written regex for files
inside `tests/`. An untracked file is reported once it is added to git.
