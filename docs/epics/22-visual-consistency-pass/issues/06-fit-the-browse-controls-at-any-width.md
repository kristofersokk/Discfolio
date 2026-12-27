# 06: Fit the browse controls at any width

**Type:** implementation

**What to build:** The fix for [21/04](../../21-collapsible-sidebar/issues/04-browse-controls-overlap-at-tablet-widths.md). On the Library and Wishlist pages the format pills, search field and sort field fit at every width, with the sidebar expanded or collapsed. The layout follows the room the controls have (a container query), not the window's width: the fields go below the pills, as on phones, until pills and fields fit beside each other. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** resolved

- [x] From 320 to 1920 px wide, sidebar expanded and collapsed, no field or label overlaps another or leaves the panel, and both fields stay wide enough to use. A browser test checks the bounding boxes at several widths, among them 768 and 900 px.
- [x] The layout is unchanged at 390 and at 1280 px, apart from what 02 changed.
- [x] Screenshots at 768 px, expanded and collapsed, are attached to the Answer.

## Answer

The controls follow the width of their own panel through a container query. The fields sit side by side below the pills from 25rem, and below each other in a narrower panel, as on phones. From 54rem the pills and fields share one row. With the sidebar expanded that row starts at a window of about 1208 px, and with it collapsed at about 1040 px. The sort field is never narrower than its longest option, so at 768 px it is 136 px wide instead of the prototype's 127.

A sweep of both pages from 320 to 1920 px in steps of 8, with the sidebar expanded and collapsed, found no overlap, nothing outside the panel and no sideways scrolling; the filter was at least 220 px wide and the sort 136. The sizes at 390 and 1280 px are the same as before. At 200% zoom of a 1280 px window the fields sit side by side below the pills, and with text of twice the size they go below each other.

Tests seen failing, in `tests/collection-controls-browser.app.test.ts`: at 768 px the filter label left the panel with the sidebar expanded, and with it collapsed the filter was 52 px wide on the Library and 111 on the Wishlist; with 32 px text the filter label left the panel.

While the list loads the controls are missing, so the cards move down when it arrives: [08](./08-show-the-browse-controls-while-the-list-loads.md).

Screenshots from the demo:

- Library: [1280](../screenshots/22-06/22-06-library-1280.png), [768, expanded](../screenshots/22-06/22-06-library-768-expanded.png), [768, collapsed](../screenshots/22-06/22-06-library-768-collapsed.png), [390](../screenshots/22-06/22-06-library-390.png), [1280 at 200% zoom](../screenshots/22-06/22-06-library-1280-zoom-200.png)
- Wishlist: [1280](../screenshots/22-06/22-06-wishlist-1280.png), [768, expanded](../screenshots/22-06/22-06-wishlist-768-expanded.png), [768, collapsed](../screenshots/22-06/22-06-wishlist-768-collapsed.png), [390](../screenshots/22-06/22-06-wishlist-390.png)
