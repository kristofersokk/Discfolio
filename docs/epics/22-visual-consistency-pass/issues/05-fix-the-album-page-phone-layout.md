# 05: Fix the Album page phone layout

**Type:** implementation

**What to build:** On phones, Release group panels use the page inset, group headers wrap the same way, and the format tabs scroll sideways with an edge fade.

**Blocked by:** 02

**Status:** resolved

- [x] Screenshots at 390 wide are attached to the Answer.
- [x] A browser test checks the group panels stay within the page inset.

## Answer

On phones (up to 30rem wide) the Edition panels keep the page inset and their rounded corners. Every group header has the Edition name with the Release count at the right of its first line, and the track count and Formats on the line below. A long name wraps beside the count; the count moves below the name only where the name would get less than 7rem, as at 200% zoom. The cover in a Release row now shrinks at that zoom, because the narrower panel would otherwise make the page scroll sideways. The loading skeleton follows the new header.

The format tabs fade out, with a chevron, only on a side that has more tabs, and have no scrollbar there. A press on a chevron scrolls the tabs, for mouse users. The arrow, Home and End keys reach every tab and bring it clear of the fades, so the chevrons are hidden from the keyboard and assistive technology. The look belongs to the shared `FormatSelector`, so the collection dialog's exact Release picker has it on phones too. The selector moved to `src/components/molecules/` and is in the component gallery.

Wider layouts are unchanged. The picker's tabs do not fit in the dialog on wide screens either; [07](./07-show-more-tabs-in-the-release-picker-on-wide-screens.md) asks whether they should fade there.

Tests seen failing, in `tests/album-phone-layout-browser.app.test.ts`: with the old panel margin, the panels' left edge was at 4 px instead of 20 (`left edge 4 and 20`); without the fade, no chevron showed at the start of the tabs; and with smooth scrolling on the whole track, a tab reached by keyboard stayed under the fade (`Cassette is covered`). The existing 200% zoom checks in `tests/browser.app.test.ts` failed until the row's cover could shrink.

Screenshots from the demo:

- Releases list: [1280](../screenshots/22-05/22-05-releases-1280.png), [390](../screenshots/22-05/22-05-releases-390.png), [320](../screenshots/22-05/22-05-releases-320.png)
- Tabs scrolled to the end: [390](../screenshots/22-05/22-05-tabs-end-390.png)
