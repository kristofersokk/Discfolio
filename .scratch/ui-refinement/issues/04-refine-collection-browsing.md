# 04: Refine Library and Wishlist browsing

**What to build:** Make saved Albums easy to recognize and browse in compact, artwork-led Library and Wishlist grids.

**Blocked by:** 01: Integrate shadcn/ui with Base UI.

**Status:** resolved

- [x] Present grouped Album cards with artwork, Album and Artist identity, and relevant Edition and Format information, preserving existing card navigation and Artist links.
- [x] Make cards efficient on small screens where space permits while retaining readable spacing, reachable actions, and no unintended horizontal scrolling at 320px, 768px, 1280px, and 200% zoom.
- [x] Provide purposeful empty states with a clear path to Search; preserve meaningful loading, error, and retry states and browsing of saved data without catalog access.
- [x] Verify populated and empty collections with missing artwork, long names, and multiple Editions, including keyboard use and accessible labels.

## Answer

Library and Wishlist now show compact, artwork-led grouped cards with explicit
Edition and Format details, plus list-specific empty states linking to Search.
Controlled browser tests cover responsive layouts, long names, missing artwork,
loading and retry, keyboard navigation, and offline saved-data workflows.
Contrast was measured at 7.73:1 or better for card text and 8.87:1 for the
focus color on the card surface. The outstanding screen-reader spot check is
tracked in [collection-prototype ticket 19](../../collection-prototype/issues/19-spot-check-screen-reader-workflows.md).
The spec and repository standards review found no remaining code findings.
Before/after screenshots and a screen-reader spot check were not captured.
