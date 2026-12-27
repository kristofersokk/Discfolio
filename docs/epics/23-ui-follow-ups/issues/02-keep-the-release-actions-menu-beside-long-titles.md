# 02: Keep the Release actions menu beside long titles

**Type:** design

**What to build:** The work of [10/11](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/11-keep-the-release-actions-menu-beside-long-titles.md). On a Release card whose title wraps at phone widths, such as _THIS MUSIC MAY CONTAIN HOPE._, keep the "⋯" Release actions menu at the top right beside the title instead of on its own line. The cause is `.release-card-heading` in `src/app/globals.css`. Choose the layout with the user.

**Blocked by:** None

**Status:** resolved

- [x] Screenshots at 1280 and 390 wide are attached to the Answer.
- [x] A browser test checks the menu's top is level with the title's first line at 390 wide.

## Comments

2026-12-27: Measured in epic 22's review. The phone inset of 22/05 made the title
column of a Release row narrower, because the action buttons stand beside the
title: 73 px instead of 105 at 390 wide, and 113 px instead of 145 at 430. "No
Jacket Required" now takes three lines at 390. The layout chosen here should
give the title more room.

## Answer

Built with [04](./04-decide-on-the-duplicate-phone-release-actions.md), whose design settles this one: with the Library and Wishlist buttons gone on phones, the title takes their room and the ⋯ menu stays at the top right, level with the title's first line, however long the title is. The gap between the two is gone as well, since the menu button has 14 px of space around its dots; at 320 wide that lets "Anniversary" stay whole. The button keeps its 44 px target. At 390 the title has 159 px instead of 73.

Wider screens are unchanged: there a title too long for its line still puts the buttons and the menu on the next one, as in the second 1280 screenshot.

Seen failing first, in `tests/album-phone-layout-browser.app.test.ts`: the title column was 73 px wide at 390, less than the room the test asks for. Its check that the menu is level with the first line passed from the start, since 22/05 had already put the menu there; it now guards that at 390 and 320 for a short, a long and a very long title and for one long word.

Screenshots from the demo, with longer titles typed into a row:

- Long title: [1280](../screenshots/23-02/23-02-long-title-1280.png), [390](../screenshots/23-02/23-02-long-title-390.png), [320](../screenshots/23-02/23-02-long-title-320.png)
- Very long title: [1280](../screenshots/23-02/23-02-very-long-title-1280.png), [390](../screenshots/23-02/23-02-very-long-title-390.png), [320](../screenshots/23-02/23-02-very-long-title-320.png)
