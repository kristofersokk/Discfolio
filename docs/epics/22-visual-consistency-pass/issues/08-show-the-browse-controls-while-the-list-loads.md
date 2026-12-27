# 08: Show the browse controls while the list loads

**Type:** follow-up

**Found in:** 22/06, while looking over the Library and Wishlist pages.

**Blocked by:** 06

**Status:** needs-triage

## Problem

While the Library or Wishlist loads, `CollectionGridSkeleton` in `src/app/library.tsx` shows only skeleton cards. The panel with the format pills and fields and the result count appear with the list, so the cards then move down by the height of both: the panel alone is 106 px high at 1280 px wide and 319 px at 390.

## Suggestion

Give the skeleton the same panel, either as a Skeleton of its layout or as the real controls, and a line for the result count, so that nothing moves when the list arrives.
