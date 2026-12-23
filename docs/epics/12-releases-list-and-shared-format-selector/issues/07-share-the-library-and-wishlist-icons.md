# 07: Share the Library and Wishlist icons

**Type:** implementation

**What to build:** Ticket 04 gives the Release rows a Library button with a records icon (three upright bars, like records on a shelf) and a Wishlist button with a heart. Make each of these one shared icon component, `LibraryIcon` and `WishlistIcon`, so the icon for each collection can be swapped in one place later. Use them wherever the app means the Library or the Wishlist: navigation, page headings, counts, collection buttons and dialogs, empty states and so on. The records icon replaces the disc icon used for the Library today. Where the disc icon means a physical disc, such as the disc-count chip, keep it.

**Blocked by:** 04: Act on Releases from their rows.

**Status:** ready-for-agent

- [ ] `LibraryIcon` (the records icon) and `WishlistIcon` (the heart, outlined, with a filled state for "on") are shared components, and no other code draws these icons directly.
- [ ] Every place that means the Library or the Wishlist uses them, including the Release row buttons and mobile title icons from ticket 04; uses of the disc icon that mean a physical disc are kept and listed in the Answer.
- [ ] Accessible names and labels are unchanged.
- [ ] Demo-mode screenshots of each changed place, at desktop and mobile widths, recorded in the Answer.
