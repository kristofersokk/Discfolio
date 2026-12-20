# 01: Derive Editions from tracklists, replacing manual Editions

**Type:** implementation

**What to build:** An Album's Releases are grouped into Editions automatically on Release discovery and every catalog refresh: Releases with the same tracklist fingerprint form one Edition whatever their Format, and Releases without a fingerprint go to a single Unknown edition. At this stage the Standard edition is named and every other group shares the Unknown edition (keyword naming comes in ticket 02). Edition identity stays stable across derivations, so Copies and wishes keep pointing at the right Edition. Manual Edition creation and per-Release assignment are gone.

**Blocked by:** None (can start immediately). Epic 10 must be resolved first.

**Status:** ready-for-agent

- [ ] Edition is a stored entity belonging to an Album; derivation runs on Release discovery and catalog refresh, never on page render alone.
- [ ] Standard edition: the group with the earliest Official Release by date; on a tie, or with no dated Official Release, the group with the most Releases. If no Release has a fingerprint, there is only an Unknown edition.
- [ ] Stable identity: each new group keeps the identity of the stored Edition it shares the most member Releases with; a group with no overlap creates a new Edition; an emptied Edition is kept while a Copy or wish references it and removed otherwise.
- [ ] Copies and Wishlist selections reference an Edition with a Format and optionally a Release; a Copy naming a Release follows that Release's Edition after re-derivation.
- [ ] Remove the Standard-edition and named-edition tables, manual Edition creation, the per-Release Edition select and Edition suggestions; schema changes go into the baseline migration in place.
- [ ] Offline, stored Editions are served unchanged.
- [ ] Route tests with the fake MusicBrainz server cover: five Releases in four Formats with one fingerprint give one Standard edition; a vinyl Release without tracks lands in Unknown; a tie for Standard is settled by group size; a Copy keeps its Edition when MusicBrainz adds a Release to the group; a Copy naming a Release follows it; an emptied Edition a wish references is kept; offline serves stored Editions.
- [ ] Edition, Edition-selection and exact-Release browser tests are updated to the new flow.
