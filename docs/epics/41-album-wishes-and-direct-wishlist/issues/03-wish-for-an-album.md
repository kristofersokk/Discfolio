# 03: Wish for an Album

**Type:** implementation

**What to build:** Pressing an Album's heart opens the Format popover and saves an Album wish, which the Wishlist page shows as "Any edition". Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] An Album wish is stored without an Edition, with its Formats and date. The database refuses a second one for the Album, and a wish that names a Release but no Edition.
- [ ] An Album can be wished for before any of its Editions or Releases is known, and that creates no Edition.
- [ ] Deriving Editions again, a catalog refresh and removing other entries leave the Album wish as it is.
- [ ] The Album's heart is on only for the Album wish. Pressing it again changes the Formats, keeping the date, or removes that wish only.
- [ ] The Album shows the chosen hint while its Editions or Releases are wished for.
- [ ] The Wishlist page lists the wish as "Any edition" beside the Album's other wishes, and the Format filter, sorting and counts include it.
- [ ] Search results and the Artist page show the Album as on the Wishlist.
- [ ] The popover works by keyboard and screen reader and at 390 wide, and gives the focus back to the heart.
- [ ] The demo has an Album with an Album wish and one with wishes at every level, both linked from `/demo`. The user guide describes Album wishes.
