# 16: Put the row buttons under the menu in narrow Release rows

**Type:** implementation

**What to build:** A Release row whose text area is 25rem or narrower, and every Release row on phones, gives its title the room that the buttons took. The ⋯ menu stays at the top right, and icon-only Library and Wishlist buttons stand under it in one narrow column. This replaces the stacked buttons of [07](./07-keep-the-row-buttons-beside-a-long-release-title.md), and is also the fix for [15](./15-break-long-release-dates-on-phones-with-large-text.md). See the [spec](../spec.md).

The user chose this on 2026-12-27: candidate A at [768 wide](../screenshots/40-16/candidates-768.png) and [390 wide](../screenshots/40-16/candidates-390.png).

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] Where the text area of a row is 25rem or narrower, and on phones, the ⋯ menu is at the top right, level with the title's first line, with the icon-only Library and Wishlist buttons one below the other under it. The title has all the width beside that column; chips may use the full width below it.
- [ ] Wider rows look as they do now.
- [ ] On phones the ⋯ menu no longer has the Library and Wishlist items or what they said about being owned or wished for, so each action is there once.
- [ ] The icon buttons keep the accessible names and states of the wide ones, have tooltips as the Edition cards' icon buttons do, and are at least 24 by 24 px. The keyboard order is the order seen, in narrow and wide rows.
- [ ] A Release that another Album holds has its buttons disabled on phones too, and its "Move here" strip fits below the chips at every width.
- [ ] The Skeleton of the rows has the new layout.
- [ ] With enlarged text nothing overlaps or is cut, and at 320 px wide with 32 px text a long date no longer makes the Album page scroll sideways.
- [ ] Browser tests measure the positions and the keyboard order.
