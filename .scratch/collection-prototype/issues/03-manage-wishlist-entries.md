# 03: Manage Wishlist entries

**What to build:** Save and edit a standard edition on the Wishlist independently of Library ownership.

**Blocked by:** 02: Save standard editions to Library.

**Status:** ready-for-agent

- [ ] An edition can be wished for with multiple desired formats or no selection, meaning any format is acceptable, even when no released formats are known.
- [ ] Each edition has at most one Wishlist entry; re-adding it opens its existing selections for editing. Multiple selected formats express interest without implying that one or all must be fulfilled.
- [ ] An edition can appear in both lists, including a wish for a format already owned. Adding ownership never changes a wish, and removing either entry does not change the other.
- [ ] Wishlist groups entries by album, sorts albums alphabetically, opens the shared detail view, persists across restart and remains editable offline.
- [ ] Final-entry confirmation and cleanup happen only when no Library or Wishlist entry for the album remains. Browser tests cover both-list membership, editing, independent removal, offline use and final-entry cancellation and confirmation.
