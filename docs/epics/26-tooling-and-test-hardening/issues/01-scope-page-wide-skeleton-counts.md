# 01: Scope page-wide skeleton counts in browser tests

**Type:** implementation

**What to build:** The fix for [16/12](../../16-retro-findings-checks-and-design-rounds/issues/12-scope-page-wide-skeleton-counts.md). `tests/browser.app.test.ts` (~850 and ~1197) counts every `[data-slot="skeleton"]` on the page or in `main` after an error, so artwork that shows its own skeleton there makes those checks timing-dependent. Scope each check to the loading region it tests, or hold the artwork responses, as 16/04 did.

**Blocked by:** None

**Status:** resolved

- [x] No browser test asserts zero skeletons over a scope where artwork loads on its own timing.

## Answer

Three checks could still count cover art that loads on its own schedule, and now leave out `[data-slot="album-artwork"]` frames:

- the failed Library and Wishlist load in `tests/browser.app.test.ts`, which now counts the navigation link's Skeletons and those in `main`, not the whole page;
- the failed Album load in the same file;
- the saved-status Skeleton of a Discography card in `tests/artist-browser.app.test.ts`, whose card holds a cover.

The other zero-Skeleton checks count a scope that has no artwork in that state.

Breaking the app on purpose showed that the scoped checks still fail: with a `Skeleton` added beside the Library error, then beside the Album error, and with `SavedStatusSkeleton` always rendered on Discography cards, each check failed with `actual: 1, expected: 0`.
