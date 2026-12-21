# 04: Triage the flaky Edition picker browser test

**Type:** follow-up

**What to investigate:** During the final checks for epic 07, one full
`npm test` run failed in a browser test that passes on its own. Find out why
it fails under the load of the full suite, and make it reliable.

**Blocked by:** None.

**Status:** needs-triage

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
