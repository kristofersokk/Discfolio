# 06: Fit the browse controls at any width

**Type:** implementation

**What to build:** The fix for [21/04](../../21-collapsible-sidebar/issues/04-browse-controls-overlap-at-tablet-widths.md). On the Library and Wishlist pages the format pills, search field and sort field fit at every width, with the sidebar expanded or collapsed. The layout follows the room the controls have (a container query), not the window's width: the fields go below the pills, as on phones, until pills and fields fit beside each other. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] From 320 to 1920 px wide, sidebar expanded and collapsed, no field or label overlaps another or leaves the panel, and both fields stay wide enough to use. A browser test checks the bounding boxes at several widths, among them 768 and 900 px.
- [ ] The layout is unchanged at 390 and at 1280 px, apart from what 02 changed.
- [ ] Screenshots at 768 px, expanded and collapsed, are attached to the Answer.
