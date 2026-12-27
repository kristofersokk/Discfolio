# 06: Fit the Album panel at any width

**Type:** implementation

**What to build:** The fix for [22/10](../../22-visual-consistency-pass/issues/10-fit-the-album-panel-at-tablet-width-and-with-large-text.md). The Album page's top panel (`.album-hero`) follows its own width through a container query, and the Search page no longer scrolls sideways with large text. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] At 768 wide with the sidebar expanded, a title such as "Required" does not break inside a word.
- [x] At 1280 wide with 32px root text, the Album page does not scroll sideways, and every button of the panel is inside it.
- [x] At 320 wide with 32px root text, the Search page does not scroll sideways. The Answer names the cause of its 2 extra pixels.
- [x] The panel's Skeleton follows the same layout, and the panel looks as it does now at 1280 and 390 wide with normal text.
- [x] Browser tests measure the three cases.

## Answer

The Album page (`.album-detail`) is a named size container, and its panel stands the cover above the text where it is at most 39.5rem (632 px) wide. That is where the panel already changed on windows without a sidebar, so only windows where the sidebar takes room look different: from 768 to about 975 px wide with the sidebar expanded, and with large text. No new panel layout was needed. The Skeleton uses the same container.

- **768 wide:** "Required" stays whole. The panel is 424 px wide there.
- **1280 wide with 32px text:** the 95 px of sideways scrolling is gone. It came from the panel's Library and Wishlist buttons, as its text column was 0 px wide.
- **The 2 extra pixels of the Search page:** in an Album result card, the 5rem cover, gap and padding left no room for the text at 320 wide with 32px text, so the text was one letter wide and the "Album" badge reached 2 px past the window. The details now go below the cover where they have less than 5rem beside it. The Artist page's cards and the cards' Skeleton share this rule. With normal text they stay beside the cover.
- **Large text at 320:** the labels of the panel's Library and Wishlist buttons may break into two lines, so the buttons stay inside the panel. A word such as "Required" still breaks there, as it is wider than the panel.
- **Normal text at 1280 and 390:** the panel and its parts keep their sizes and places. The button labels sit under a pixel higher, from the shared `Button`'s `wrap`.

Seen failing first in `tests/album-panel-layout-browser.app.test.ts`: "the Album panel and its Skeleton follow the room they have" (`Skeleton at 768` was not stacked) and "the Search results fit a phone with large text" (the text beside the cover was 68 px wide at 390). The first stopped at 768, so its large-text part was not seen failing; the 95 px were measured in the demo instead. `tests/edition-selection-browser.app.test.ts` expected two columns at 768 and now expects one.

Left for triage: [14](./14-leave-room-beside-the-sidebar-with-large-text.md) and [15](./15-break-long-release-dates-on-phones-with-large-text.md).

| Case                    | Before                                                               | After                                                              |
| ----------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Panel, 1280             | [before](../screenshots/40-06/panel-before-1280.png)                 | [after](../screenshots/40-06/panel-after-1280.png)                 |
| Panel, 390              | [before](../screenshots/40-06/panel-before-390.png)                  | [after](../screenshots/40-06/panel-after-390.png)                  |
| Panel, 768              | [before](../screenshots/40-06/panel-before-768.png)                  | [after](../screenshots/40-06/panel-after-768.png)                  |
| Panel, 1280, large text | [before](../screenshots/40-06/panel-before-1280-large-text.png)      | [after](../screenshots/40-06/panel-after-1280-large-text.png)      |
| Card, 390, large text   | [before](../screenshots/40-06/search-card-before-390-large-text.png) | [after](../screenshots/40-06/search-card-after-390-large-text.png) |
| Card, 320, large text   | [before](../screenshots/40-06/search-card-before-320-large-text.png) | [after](../screenshots/40-06/search-card-after-320-large-text.png) |
