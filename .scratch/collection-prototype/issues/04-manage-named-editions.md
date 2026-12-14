# 04: Manage named editions

**What to build:** Create, save and rename named editions alongside an album's standard edition, without requiring an exact release.

**Blocked by:** 03: Manage Wishlist entries.

**Status:** ready-for-agent

- [ ] The shared album detail view shows the standard edition without a standard label and allows free-text named editions to be created and saved to either list without selecting a release.
- [ ] Named editions are unique within an album after ignoring case and surrounding whitespace. Conflicting creation or rename is rejected clearly rather than merging editions.
- [ ] Renaming an edition updates the same edition in Library and Wishlist while preserving its owned formats and desired formats.
- [ ] Removing an edition from both lists retains its metadata and corrections while another edition of the album remains saved; removing the album's final entry warns before deleting all its local edition metadata.
- [ ] Browser tests cover creation, naming conflicts, cross-list rename, independent formats, offline editing and metadata retention and cleanup.
