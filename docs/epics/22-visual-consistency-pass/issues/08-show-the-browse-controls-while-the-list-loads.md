# 08: Show the browse controls while the list loads

**Type:** follow-up

**Found in:** 22/06, while looking over the Library and Wishlist pages.

**Blocked by:** 06

**Status:** ready-for-agent

## Problem

While the Library or Wishlist loads, `CollectionGridSkeleton` in `src/app/library.tsx` shows only skeleton cards. The panel with the format pills and fields and the result count appear with the list, so the cards then move down by the height of both: the panel alone is 106 px high at 1280 px wide and 319 px at 390.

## Suggestion

Give the skeleton the same panel, either as a Skeleton of its layout or as the real controls, and a line for the result count, so that nothing moves when the list arrives.

## Acceptance criteria

The user chose on 2026-12-27 to fix this in the epic.

- [ ] While the Library or Wishlist loads, the panel's and the result count's space is there, and the first card does not move when the list arrives, at 390, 768 and 1280 wide with the sidebar expanded and collapsed.
- [ ] A browser test compares the first card's position before and after the list arrives.
