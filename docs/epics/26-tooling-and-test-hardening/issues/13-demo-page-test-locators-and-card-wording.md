# 13: Demo page test locators and card wording

**Type:** implementation

**What to build:** The fix for [17/08](../../17-demo-cover-art-and-demo-page/issues/08-demo-page-test-locators-and-spec-wording.md). Give the demo page's cards and descriptions `data-slot='demo-card'` and `data-slot='demo-card-description'`, and find them by those hooks in `tests/demo-page-browser.app.test.ts` instead of `main li:has(a)` and `p`. Reword ticket 17/03's Answer to say that the cards are local to the page, not shared components.

**Blocked by:** None

**Status:** resolved

- [x] The demo page test finds cards and descriptions only by `data-slot` or role.
- [x] 17/03's Answer says the cards are local to the page.

## Answer

- The demo page's cards carry `data-slot='demo-card'` and their descriptions `data-slot='demo-card-description'`. `tests/demo-page-browser.app.test.ts` finds cards and descriptions by those hooks, and the links and headings by role. Nothing visible changed, so no screenshots were taken.
- 17/03's Answer now says that the cards are local to the page, not shared components.
- Seen failing before the hooks were added: `every demo page link opens its view, as a card with title and description`, which found 0 links where it expects 10.
