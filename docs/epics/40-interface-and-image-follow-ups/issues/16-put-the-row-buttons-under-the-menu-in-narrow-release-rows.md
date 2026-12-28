# 16: Put the row buttons under the menu in narrow Release rows

**Type:** implementation

**What to build:** A Release row whose text area is 25rem or narrower, and every Release row on phones, gives its title the room that the buttons took. The ⋯ menu stays at the top right, and icon-only Library and Wishlist buttons stand under it in one narrow column. This replaces the stacked buttons of [07](./07-keep-the-row-buttons-beside-a-long-release-title.md), and is also the fix for [15](./15-break-long-release-dates-on-phones-with-large-text.md). See the [spec](../spec.md).

The user chose this on 2026-12-27: candidate A at [768 wide](../screenshots/40-16/candidates-768.png) and [390 wide](../screenshots/40-16/candidates-390.png).

**Blocked by:** 07

**Status:** resolved

- [x] Where the text area of a row is 25rem or narrower, and on phones, the ⋯ menu is at the top right, level with the title's first line, with the icon-only Library and Wishlist buttons one below the other under it. The title has all the width beside that column; chips may use the full width below it.
- [x] Wider rows look as they do now.
- [x] On phones the ⋯ menu no longer has the Library and Wishlist items or what they said about being owned or wished for, so each action is there once.
- [x] The icon buttons keep the accessible names and states of the wide ones, have tooltips as the Edition cards' icon buttons do, and are at least 24 by 24 px. The keyboard order is the order seen, in narrow and wide rows.
- [x] A Release that another Album holds has its buttons disabled on phones too, and its "Move here" strip fits below the chips at every width.
- [x] The Skeleton of the rows has the new layout.
- [x] With enlarged text nothing overlaps or is cut, and at 320 px wide with 32 px text a long date no longer makes the Album page scroll sideways.
- [x] Browser tests measure the positions and the keyboard order.

## Answer

Built as candidate A. The stylesheet alone decides, by the width of the Releases list (34.95rem, which leaves the text of a row 25rem); a phone's list is always narrower, so phones need no rule of their own for it. The title, badge, metadata line and "Moved here by you" stand beside the column; the chips and all that follows use the full width below it.

- Each row has the two buttons twice, with text before the menu and as icons after it, and shows one pair. That makes the keyboard order the order seen in both layouts: Library, Wishlist, menu in a wide row, and menu, Library, Wishlist in a narrow one. The hidden pair is out of the page for the keyboard and for assistive technology.
- The icons have the `title` tooltip of the Edition cards' icon buttons; a blocked one says why instead, such as "Already in your Library". They are 32 by 32 px.
- The phone menu's Library and Wishlist items are gone, "Remove from …" included. As on wide screens, a lit button opens the collection dialog, where removing is a deliberate step. Phones could remove a wish directly from the menu before.
- With enlarged text that leaves no room for the title between the cover and the column (a list of 16.5rem or less), the menu and the icons stand in a line below the title and its facts.
- A date still moves to the next line whole, and now breaks when it is wider than a line, which fixes [15](./15-break-long-release-dates-on-phones-with-large-text.md).
- "Move here" wraps its text where the strip is narrower than the button, as at 320 wide with 32 px text.
- When a new width has hidden the button that opened the collection dialog, closing it moves the focus to the Editions heading, as when the button is gone.

Wide rows were measured at 1024 and 1280 before and after: the title text, buttons, menu, chips and strip are where they were.

Tests seen failing before the change:

- "a narrow Release row has its actions as icons under the menu, beside the title": the buttons were beside the menu, with text.
- "on phones a Release row has its collection actions as icon buttons, and not in its menu" and "on phones a moved Release cannot be added from its row, …": no such buttons on phones.
- "skeleton Release rows size and place their buttons like the real ones": no column at 768 wide.
- "the Album panel and its Skeleton follow the room they have", now also at 320 wide with 32 px text: the page scrolled sideways.

"the old Album says where the Release of a Copy went, …" failed after merging `main`, before this change: 40/03 made each cover a named group, and the test of 39/08 counted every group. It now counts only the moved-Release group.

Reviewed in the demo: [before and after at 768 and 390 wide](../screenshots/40-16/before-and-after.png), and unchanged at 1280 wide with a [long title](../screenshots/40-16/long-title-1280.png) and a [Release that another Album holds](../screenshots/40-16/listed-elsewhere-1280.png).
