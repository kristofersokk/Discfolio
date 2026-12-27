# 06: Fit the Album panel at any width

**Type:** implementation

**What to build:** The fix for [22/10](../../22-visual-consistency-pass/issues/10-fit-the-album-panel-at-tablet-width-and-with-large-text.md). The Album page's top panel (`.album-hero`) follows its own width through a container query, and the Search page no longer scrolls sideways with large text. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] At 768 wide with the sidebar expanded, a title such as "Required" does not break inside a word.
- [ ] At 1280 wide with 32px root text, the Album page does not scroll sideways, and every button of the panel is inside it.
- [ ] At 320 wide with 32px root text, the Search page does not scroll sideways. The Answer names the cause of its 2 extra pixels.
- [ ] The panel's Skeleton follows the same layout, and the panel looks as it does now at 1280 and 390 wide with normal text.
- [ ] Browser tests measure the three cases.
