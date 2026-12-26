# 02: Run app tests against one test build

**Type:** implementation

**What to build:** `npm test` compiles the app once instead of once per app test file. A Node test global setup builds `.builds/test` with `next build` on every run, and app tests start a production server on it, each with its own port, config directory and mock catalog and artwork URLs. The component gallery test's production check uses this build instead of its own. The tests that need dev mode (the component gallery browser test and the demo mode tests) keep `next dev` with their own build names. The normal check level runs its tests without the global setup. See the [spec](../spec.md).

Before building, compare epic 28's per-file timings (28/04) with the 5-minute target. If the target cannot be reached even with 03, report why in the Answer and stop for the user to revisit it.

**Blocked by:** 01

**Status:** resolved

- [x] `npm test` builds `.builds/test` once per run, before any test file starts; the normal level does not build it.
- [x] Every app test except the dev-mode ones runs against a production server on the test build and passes.
- [x] No per-file setting (port, config directory, catalog and artwork URLs) is fixed at build time; the Answer says how this was checked.
- [x] The component gallery and demo mode tests still run on `next dev`, each with its own build name.
- [x] The code conventions' app test rules say that app tests use the shared test build, and when a test may use `next dev` instead.
- [x] The Answer records `npm test`'s time against epic 28's baseline.

## Comments

2026-12-26, from the epic 28 review: `test:normal` is `npm test -- <pattern>`
and `tests/check-runner.test.ts` requires that form, so the global setup build
would also run in the normal level unless the script and that test change with
it. The app-test guard's starters (`scripts/apptest-check.mjs`) may need the
new way of starting the server.

## Answer

`npm test` now runs `test:files` (the plain test command) with the global setup `tests/setup/build-test-app.mjs`, which builds `.builds/test` with `next build` (about 5 s) on every run. A failed build stops the run. `test:normal` runs `test:files` without it. App tests start `scripts/browser-test-server.mjs`, which serves that build in production mode and refuses to start unless the same run made the build. With `--dev` it runs `next dev` for demo mode and refuses the build name `test`. The demo mode and gallery tests build into `demo-startup`, `demo-page`, `demo-search` and `gallery`. No test copies the app any more.

**Times** (16 logical cores, one file at a time): `npm test` took 445 s for 413 tests, all passing, against 726 s before the epic, when the whole full check took 746 s. App test files went from 589 s to 287 s; the others take about 150 s, as before. The slowest files:

| File                       | Before | After |
| -------------------------- | ------ | ----- |
| `browser.app`              | 204 s  | 93 s  |
| `artist-browser.app`       | 91 s   | 64 s  |
| `derived-editions`         | 43 s   | 44 s  |
| `demo-page-browser.app`    |        | 26 s  |
| `artwork`                  |        | 19 s  |
| `album-search`             |        | 18 s  |
| `releases-list-browser`    | 52 s   | 17 s  |
| `releases-loading-browser` | 57 s   | 16 s  |

The 5-minute target needs 03: no file is near it alone, so parallel files can reach it.

**Settings fixed by the build:** none that differ per file. The built server code still reads `DISCFOLIO_CONFIG_DIR`, `DISCFOLIO_MUSICBRAINZ_URL` and `DISCFOLIO_ARTWORK_URL` from `process.env`, the build's own config directory is nowhere in the output, and the port is only given to the server. The only prerendered pages are the not-found and error pages, `/demo` and `/gallery`. `/demo` therefore fixes `DISCFOLIO_DEMO_MODE` at build time, so demo mode cannot run on this build. The font is also fixed: the build replaces the Google font with a missing one, keyed by the exact URL that the settings in `src/app/layout.tsx` give, so changing those settings fails the test build until the URL is updated.

**Timing assumptions found:** the faster server broke three checks, all in the tests. One expected focus in a dialog at once, one tabbed to a button before a failed cover added its Retry button, and one measured page width in the same frame as a resize. In 40 tries, 13 were too wide in the first measurement and none in the next frame; the width checks that shared this pattern now use `tests/support/fits-window.ts`. The first unfiltered run failed on that width check; the run timed above came after the fix.
