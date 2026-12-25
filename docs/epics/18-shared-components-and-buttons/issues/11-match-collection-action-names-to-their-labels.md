# 11: Match collection action names to their labels

**Type:** implementation

**What to build:** The labelled Library and Wishlist actions show "Library", "In Library", "Wishlist" or "On Wishlist", but the Album hero's accessible names are "Add Album to Library" and "Remove Album from Library". A label that is part of the visible text should also be part of the accessible name (WCAG 2.5.3 Label in Name), so "In Library" and "On Wishlist" are missing from the names of the on actions. Change the names (and the browser tests that find them) so each contains its visible label.

**Blocked by:** 05

**Status:** needs-triage

- [ ] Every labelled collection action's accessible name contains its visible text.
- [ ] Browser tests find the actions by the new names.
