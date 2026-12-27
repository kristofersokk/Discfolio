# 08: Show the browse controls while the list loads

**Type:** follow-up

**Found in:** 22/06, while looking over the Library and Wishlist pages.

**Blocked by:** 06

**Status:** resolved

## Problem

While the Library or Wishlist loads, `CollectionGridSkeleton` in `src/app/library.tsx` shows only skeleton cards. The panel with the format pills and fields and the result count appear with the list, so the cards then move down by the height of both: the panel alone is 106 px high at 1280 px wide and 319 px at 390.

## Suggestion

Give the skeleton the same panel, either as a Skeleton of its layout or as the real controls, and a line for the result count, so that nothing moves when the list arrives.

## Acceptance criteria

The user chose on 2026-12-27 to fix this in the epic.

- [x] While the Library or Wishlist loads, the panel's and the result count's space is there, and the first card does not move when the list arrives, at 390, 768 and 1280 wide with the sidebar expanded and collapsed.
- [x] A browser test compares the first card's position before and after the list arrives.

## Answer

While a list loads, `CollectionGridSkeleton` also shows a Skeleton of the controls' panel and of the result count, in the real layout's classes. The pills hold their labels unseen, so they have the real widths and wrap where the real ones do.

Only a Library with an unknown Format has the Unknown pill, and in some widths, among them 768 px, that pill needs a line of its own (41 px). The browser therefore remembers in a cookie, as for the sidebar, whether the Library had one, and the server leaves room for it. **Exception:** on the first visit in a browser, or the first after the last or first unknown Format came or went, the cards can still move by that line at those widths. Asking the database instead would always be right, but the page renders on the server again at every letter typed in the filter.

An empty Library or Wishlist shows the controls and "Showing 0 of 0 albums", and still does, so its panel stays in place too; the message then replaces the placeholder cards. A failed load replaces everything with the error, as before.

Tests seen failing, in `tests/collection-controls-browser.app.test.ts`: the first card went from 158 to 537 px at 390 px wide, on both pages and with the sidebar expanded and collapsed. Without the cookie, a sweep of widths showed the Library card of unknown Format moving by 41 px at 320, 480, 768 and 820 px.

Screenshots from the demo, loading beside loaded:

- Library: [1280](../screenshots/22-08/22-08-library-1280.png), [390](../screenshots/22-08/22-08-library-390.png)
- Wishlist: [1280](../screenshots/22-08/22-08-wishlist-1280.png), [390](../screenshots/22-08/22-08-wishlist-390.png)
