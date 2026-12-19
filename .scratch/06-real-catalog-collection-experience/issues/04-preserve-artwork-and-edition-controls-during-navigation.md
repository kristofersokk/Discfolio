# 04: Preserve artwork and Edition controls during navigation

**Type:** implementation

**What to build:** Preserve visual continuity when collectors open Library or Wishlist Albums, and keep Edition actions easy to scan and use at every screen size.

**Blocked by:** 01: Show metadata provenance and conflicts.

**Status:** resolved

## Answer

- Implemented in commit `0606217`.
- Verified with the artwork transition unit and browser test suite.

- [ ] Reuse the exact displayed cover for Library and Wishlist navigation, including supported return transitions.
- [ ] Preserve the selected grouped Album view instead of silently choosing a different Edition.
- [ ] Respect reduced-motion preferences and provide a clean fallback when transitions are unsupported.
- [ ] Place Edition Library, Wishlist, and three-dot actions in one row where space permits and wrap accessibly on narrow screens.
- [ ] Add browser coverage for both navigation directions, grouped Editions, reduced motion, unsupported transitions, keyboard use, and narrow layouts.

