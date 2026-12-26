# 13: Demo page test locators and card wording

**Type:** implementation

**What to build:** The fix for [17/08](../../17-demo-cover-art-and-demo-page/issues/08-demo-page-test-locators-and-spec-wording.md). Give the demo page's cards and descriptions `data-slot='demo-card'` and `data-slot='demo-card-description'`, and find them by those hooks in `tests/demo-page-browser.app.test.ts` instead of `main li:has(a)` and `p`. Reword ticket 17/03's Answer to say that the cards are local to the page, not shared components.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The demo page test finds cards and descriptions only by `data-slot` or role.
- [ ] 17/03's Answer says the cards are local to the page.
