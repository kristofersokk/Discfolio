# 07: Share the Library and Wishlist icons

**Type:** implementation

**What to build:** Ticket 04 gives the Release rows a Library button with a records icon (three upright bars, like records on a shelf) and a Wishlist button with a heart. Make each of these one shared icon component, `LibraryIcon` and `WishlistIcon`, so the icon for each collection can be swapped in one place later. Use them wherever the app means the Library or the Wishlist: navigation, page headings, counts, collection buttons and dialogs, empty states and so on. The records icon replaces the disc icon used for the Library today. Where the disc icon means a physical disc, such as the disc-count chip, keep it.

**Blocked by:** 04: Act on Releases from their rows.

**Status:** resolved

- [x] `LibraryIcon` (the records icon) and `WishlistIcon` (the heart, outlined, with a filled state for "on") are shared components, and no other code draws these icons directly.
- [x] Every place that means the Library or the Wishlist uses them, including the Release row buttons and mobile title icons from ticket 04; uses of the disc icon that mean a physical disc are kept and listed in the Answer.
- [x] Accessible names and labels are unchanged.
- [x] Demo-mode screenshots of each changed place, at desktop and mobile widths, recorded in the Answer.

## Answer

`LibraryIcon` and `WishlistIcon` (`src/app/collection-icons.tsx`, from
ticket 04) now draw the Library and Wishlist everywhere. No other code draws
these icons. Accessible names and labels are unchanged.

### Changed places

- `src/app/navigation.tsx`: the Library and Wishlist links in the sidebar and
  the phone navigation. The Search icon stays inline.
- `src/app/albums/[id]/edition-selections.tsx`: the Library and Wishlist
  buttons of the Album hero and of each Edition card (the old disc and
  outline-heart SVGs). The heart is filled when on, as before.
- `src/app/globals.css`: removed the `collection-icon-shape` and
  `collection-icon-center` rules of the old SVGs. The Edition card text now
  lines up with the records icon's first bar.
- `tests/exact-release-browser.test.ts`: that alignment check measures the
  records icon's first bar instead of the disc's circle.

Already shared from 04: the Release row buttons and the phone menu and
title icons. No test needed to change behaviour, so the existing browser
tests cover the swap.

### Kept disc icons (a physical disc)

- The disc-count chip in `release-detail-chips.tsx`.
- The Discfolio brand mark in the sidebar header.

The back arrow, the group chevron and the other chip icons are not
collections.

### Screenshots

Demo mode, in [screenshots/12-07](../screenshots/12-07/), at 1280 and 390
px wide, outlined in red: `12-07-final-navigation-*`,
`12-07-final-album-hero-*` and `12-07-final-edition-actions-*`.
