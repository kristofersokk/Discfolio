# 01: Scope page-wide skeleton counts in browser tests

**Type:** implementation

**What to build:** The fix for [16/12](../../16-retro-findings-checks-and-design-rounds/issues/12-scope-page-wide-skeleton-counts.md). `tests/browser.app.test.ts` (~850 and ~1197) counts every `[data-slot="skeleton"]` on the page or in `main` after an error, so artwork that shows its own skeleton there makes those checks timing-dependent. Scope each check to the loading region it tests, or hold the artwork responses, as 16/04 did.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] No browser test asserts zero skeletons over a scope where artwork loads on its own timing.
