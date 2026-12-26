# 11: Match collection action names to their labels

**Type:** implementation

**What to build:** The labelled Library and Wishlist actions show "Library", "In Library", "Wishlist" or "On Wishlist", but the Album hero's accessible names are "Add Album to Library" and "Remove Album from Library". A label that is part of the visible text should also be part of the accessible name (WCAG 2.5.3 Label in Name), so "In Library" and "On Wishlist" are missing from the names of the on actions. Change the names (and the browser tests that find them) so each contains its visible label.

**Blocked by:** 05

**Status:** resolved

- [x] Every labelled collection action's accessible name contains its visible text.
- [x] Browser tests find the actions by the new names.

## Answer

Fixed in the epic's review fixes. The Album hero's on actions are named "In Library: remove Album" and "On Wishlist: remove Album", so each name starts with the visible label; the off names ("Add Album to Library") already contain "Library" or "Wishlist". Release row actions already met it ("Add to Library", "In Library: edit collection…"). Edition card actions are icon-only, so their names are unchanged. The hero and Edition card actions no longer set `aria-pressed`, since their names say what a press does ("…, toggle button, pressed" contradicted "Remove"); `CollectionAction` lost its `pressed` prop. `tests/edition-selection-browser.test.ts` finds the hero by the new name and checks no action is a toggle.
