# 03: Manage Wishlist entries

**What to build:** Save and edit a standard edition on the Wishlist independently of Library ownership.

**Blocked by:** 02: Save standard editions to Library.

**Status:** resolved

- [x] An edition can be wished for with multiple desired formats or no selection, meaning any format is acceptable, even when no released formats are known.
- [x] Each edition has at most one Wishlist entry; re-adding it opens its existing selections for editing. Multiple selected formats express interest without implying that one or all must be fulfilled.
- [x] An edition can appear in both lists, including a wish for a format already owned. Adding ownership never changes a wish, and removing either entry does not change the other.
- [x] Wishlist groups entries by album, sorts albums alphabetically, opens the shared detail view, persists across restart and remains editable offline.
- [x] Final-entry confirmation and cleanup happen only when no Library or Wishlist entry for the album remains. Browser tests cover both-list membership, editing, independent removal, offline use and final-entry cancellation and confirmation.

## Answer

- Implemented independent Wishlist entries and desired-format editing, including
  offline use and shared final-entry cleanup with the Library.
- Added a reviewed migration, upgrade and browser coverage, and standalone
  verification.
