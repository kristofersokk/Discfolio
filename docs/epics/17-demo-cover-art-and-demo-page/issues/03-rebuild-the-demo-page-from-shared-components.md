# 03: Rebuild the demo page from shared components

**Type:** implementation

**What to build:** The demo page shows its collection views and search and artist views as clear sections of cards, each with a title, a description and a link, using shared components and the theme, without a design round.

**Blocked by:** None

**Status:** resolved

- [x] Every demo link still opens the same view.
- [x] No link text runs into its description; headings are spaced like other pages.
- [x] Screenshots at 1280 and 390 wide are attached to the ticket answer.

## Answer

- `src/app/demo/page.tsx` now renders two titled sections ("Collection views", "Search and artist views"), each a grid of cards. The cards are local to the page (`DemoCard` and `DemoSection` in that file), not shared components. Each is a bordered `bg-surface` card with a brand-coloured title link (whole card clickable) and a separate muted description, using theme colours and the same heading spacing as other pages. Every link keeps its href; the second featured Album and the Album, RAYE and Tom Misch search links gained a description.
- Test: `tests/demo-page-browser.test.ts` starts the demo (no network, no artwork download), checks both section headings, the nine link targets, that each card has one title link and one description, and that every link opens (200).
- Screenshots (taken with `npm run shot`, a demo run from this worktree, now stopped):
    - Desktop: ![demo page at 1280](../screenshots/17-03/17-03-demo-page-desktop.png)
    - Mobile: ![demo page at 390](../screenshots/17-03/17-03-demo-page-mobile.png)
