# 05: Correct released-format evidence

**What to build:** Record what formats an edition is known to have been released in, separately from what the collector owns or wants.

**Blocked by:** 03: Manage Wishlist entries.

**Status:** resolved

- [x] An edition's detail view distinguishes known released formats from owned and desired formats, and explains that a known release does not mean current availability and missing evidence means unknown.
- [x] A collector can add and remove personal evidence for vinyl/LP, CD, digital and cassette, including offline. Correcting evidence does not change ownership or wishes.
- [x] A format can be owned or wished for even without released-format evidence. Unsupported media is not mislabeled as a supported format.
- [x] User-supplied evidence persists locally and remains distinguishable from catalog-derived evidence. Browser tests cover evidence changes, unknown formats and their independence from personal selections.

## Answer

- Added personal released-format evidence for saved standard and named editions,
  independent of Library and Wishlist selections.
- Verified migration, API and browser behavior, production build and standalone
  offline persistence; reviewed the changes against the ticket and conventions.
