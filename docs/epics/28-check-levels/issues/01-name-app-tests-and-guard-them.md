# 01: Name app tests and guard their names

**Type:** implementation

**What to build:** Every test file that starts the real app, a demo, a browser or a build ends in `.app.test.ts`, and a new guard check (`npm run apptest:check` or a similar name beside `windowshide:check`) fails in both directions: a test file that starts one of them without the `.app` ending, and an `.app.test.ts` file that starts none. Use the per-file timings from 04 first to confirm which ones are app tests; a file that only spawns small scripts, git or node for a fast check stays a normal test. Add the guard to the fast checks of `npm run check`. See the [spec](../spec.md).

**Blocked by:** 04

**Status:** resolved

- [x] Every test file that starts a browser, the app, a demo or a build ends in `.app.test.ts`, confirmed by per-file timings listed in the Answer.
- [x] The guard fails on an unmarked file that starts one of them, and on an `.app.test.ts` file that starts none, naming the file and the reason.
- [x] The guard passes on a file that spawns only a small script.
- [x] The guard runs as a fast check in `npm run check`.
- [x] Tests for the guard use fixtures, as `tests/windowshide-check.test.ts` does.
- [x] `npm test` still runs every test file, and the full check passes.

## Answer

`npm run apptest:check` (`scripts/apptest-check.mjs`, tested by
`tests/apptest-check.test.ts`) is a fast check in `npm run check`. It reads
each test file under `tests/` together with the helpers it imports, and counts
a Playwright import, `browser-test-server.mjs`, `run-server.mjs`,
`start-standalone.mjs`, `next dev|start`, `demo-mode.mjs` or a Next build.

The app tests, with their seconds from the last full run before the rename
(581 s in all):

| File                                            | Seconds |
| ----------------------------------------------- | ------- |
| `tests/browser.app.test.ts`                     | 201.2   |
| `tests/artist-browser.app.test.ts`              | 89.3    |
| `tests/releases-loading-browser.app.test.ts`    | 57.2    |
| `tests/releases-list-browser.app.test.ts`       | 50.9    |
| `tests/component-gallery-browser.app.test.ts`   | 29.3    |
| `tests/release-row-actions-browser.app.test.ts` | 23.5    |
| `tests/edition-selection-browser.app.test.ts`   | 21.8    |
| `tests/demo-page-browser.app.test.ts`           | 21.7    |
| `tests/exact-release-browser.app.test.ts`       | 21.1    |
| `tests/artwork-transition-browser.app.test.ts`  | 20.1    |
| `tests/edition-corrections-browser.app.test.ts` | 17.2    |
| `tests/release-discovery-browser.app.test.ts`   | 12.2    |
| `tests/demo-album-search-browser.app.test.ts`   | 9.4     |
| `tests/demo-mode-startup.app.test.ts`           | 6.2     |

Kept as normal tests:

- Slow tests that start none of the above. They call route handlers and
  library code in-process against a local fake service:
  `derived-editions` (152 s), `release-metadata` (61 s), `eligibility` (22 s),
  `artwork` (19 s), `album-search` (18 s), `release-discovery` (13 s),
  `musicbrainz-dropped-items` (10 s) and `search-cache` (7 s). The 66 normal
  tests took 353 s in all, which is **over ticket 02's 5-minute warning** and
  the spec's 1–3 minutes.
- `browser-test-server.test.ts` (1 s) runs the server only to see it refuse bad
  settings. The guard names this one exception; anything else that file starts
  still counts.
- `seed-with-demo-data`, `demo-mode-seed`, `demo-derived-editions`,
  `standalone`, `shot-args` and `worktree-clean` run or import only small
  scripts or library code.

The timings reporter is now `scripts/timings-reporter.mjs`: its old name
matched Node's `test-*.mjs` pattern, so `npm test` ran it as a test file.
