# 04: Triage the flaky Edition picker browser test

**Type:** follow-up

**What to investigate:** During the final checks for epic 07, one full
`npm test` run failed in a browser test that passes on its own. Find out why
it fails under the load of the full suite, and make it reliable.

**Blocked by:** None.

**Status:** resolved

## Findings to triage

- Test: "Edition picker offers scoped and Unclassified Releases without
  implicit unspecified ownership" in `tests/exact-release-browser.test.ts`.
- It failed once in a full `npm test` run on Windows: after `page.reload()`,
  `openAlbumMenuItem(page, 'Manage Wishlist')` timed out after 30 seconds
  waiting for `getByLabel('Album actions')` (test line 817, helper line 13).
- It then passed 3 of 3 runs on its own, and the next full `npm test` run
  passed 139 of 139.
- Epic 07 only rewrote this test's imports, and its fix in issue 02 touched
  the Artist page and the Album Back link, not this flow, so the flakiness
  probably predates the epic.

## Comments

- 2026-12-21, epic 08: a second browser test flaked the same way during ticket 08/02. "unified search finds Artists and preserves browser search behavior" in `tests/artist-browser.test.ts` timed out in `waitForFunction` in one full `npm test` run, then passed on its own and in the next full run. The Edition picker test also flaked again once during ticket 08/03. This points to browser tests in general being timing-sensitive under full-suite load, not to one test.
- 2026-12-21, epic 09: the Artist browser test flake in the comment above had its own cause, a race in Artist scroll restoration, fixed in [09/09](../../09-linear-automatic-migrations/issues/09-artist-browser-scroll-restoration-test-is-flaky.md#answer). It does not explain this Edition picker timeout, which happens after `page.reload()` on an Album detail page, so this issue stays open.

## Answer

- **The test environment was wrong, not the app.** Browser tests keep their
  databases in `.scratch/`. Tailwind's automatic source detection scans the
  project, and because `.gitignore` keeps `.scratch/.gitkeep`, it does not
  skip `.scratch` and reports it as a watched directory. Webpack in the
  browser-test dev server watched it, so every database write (each save,
  and the test's own inserts) started a client rebuild. A `page.reload()`
  that landed during that rebuild could load a half-written
  `app/layout.js`, the page never hydrated, and it stayed on "Loading
  album...", with no Album actions button. `.data/`, the database folder of
  `npm run dev`, is ignored as a whole, so people using the app were not
  affected.
- **Evidence.**
    - In a failing run, browser logging showed `[Fast Refresh] rebuilding`
      after every `PUT .../selections`. The reload came 25ms after one such
      rebuild started, `app/layout.js` threw `Invalid or unexpected token`,
      and the screenshot showed "Loading album..." until the 30-second
      timeout. The call log never resolved `getByLabel('Album actions')`,
      the same as the reported failures.
    - A probe dev server with its config folder in `.scratch/` rebuilt after
      10 of 10 file writes; with it in the system temp folder or in
      `.data/`, after 0.
    - Tailwind's scanner lists `.scratch` among its source globs, and its
      PostCSS plugin reports `.scratch` and `.scratch/.gitkeep` as
      dependencies of `globals.css`.
    - Alone, and with 4 or 6 copies in parallel (18 runs), the test always
      passed. It failed in 1 of 2 full `npm test` runs and in 1 of 3 runs
      of the five test files from `edition-corrections-browser` to
      `exact-release-browser`, both times at an `openAlbumMenuItem` after
      `page.reload()` (lines 793 and 917).
- **Fix.** `src/app/globals.css` adds `@source not '../../.scratch'`, so
  Tailwind neither scans nor reports `.scratch`, and database writes there
  no longer rebuild the page. The probe then rebuilt after 0 of 10 writes.
  The built CSS does not change: no class names come from `.scratch`.
- **Regression test.** `tests/browser-test-server.test.ts` runs the
  stylesheet through Tailwind's PostCSS plugin, with a database file in a
  `.scratch` folder, and checks that no dependency it reports is in
  `.scratch`. It failed before the fix.
- The other browser tests that keep databases in `.scratch`, which the
  epic 08 comment suspected, had the same exposure and gain the same fix.
- **A second race the fix exposed.** Without the rebuilds the pages load
  sooner, and the cache check in "Edition selections keep sidebar counts
  distinct and stable across navigation" (`tests/edition-selection-browser.test.ts`)
  failed in 3 of 8 runs of the five files. It counted every versioned
  artwork response after the reload, including the Edition cards' artwork,
  which can load for the first time after the reload and so cannot come
  from the cache. It now counts only the Album artwork it waits for. It
  then passed 12 of 12 runs, 4 at a time in parallel.
- **Stability.** With the stylesheet fix, the Edition picker test passed 8
  of 8 runs of the five files. With both changes, two full `npm test` runs
  in a row passed with no failures.
