# 01: Derive Editions from tracklists, replacing manual Editions

**Type:** implementation

**What to build:** An Album's Releases are grouped into Editions automatically on Release discovery and every catalog refresh: Releases with the same tracklist fingerprint form one Edition whatever their Format, and Releases without a fingerprint go to a single Unknown edition. At this stage the Standard edition is named and every other group shares the Unknown edition (keyword naming comes in ticket 02). Edition identity stays stable across derivations, so Copies and wishes keep pointing at the right Edition. Manual Edition creation and per-Release assignment are gone.

**Blocked by:** None (can start immediately). Epic 10 must be resolved first.

**Status:** resolved

- [x] Edition is a stored entity belonging to an Album; derivation runs on Release discovery and catalog refresh, never on page render alone.
- [x] Standard edition: the group with the earliest Official Release by date; on a tie, or with no dated Official Release, the group with the most Releases. If no Release has a fingerprint, there is only an Unknown edition.
- [x] Stable identity: each new group keeps the identity of the stored Edition it shares the most member Releases with; a group with no overlap creates a new Edition; an emptied Edition is kept while a Copy or wish references it and removed otherwise.
- [x] Copies and Wishlist selections reference an Edition with a Format and optionally a Release; a Copy naming a Release follows that Release's Edition after re-derivation.
- [x] Remove the Standard-edition and named-edition tables, manual Edition creation, the per-Release Edition select and Edition suggestions; schema changes go into the baseline migration in place.
- [x] Offline, stored Editions are served unchanged.
- [x] Route tests with the fake MusicBrainz server cover: five Releases in four Formats with one fingerprint give one Standard edition; a vinyl Release without tracks lands in Unknown; a tie for Standard is settled by group size; a Copy keeps its Edition when MusicBrainz adds a Release to the group; a Copy naming a Release follows it; an emptied Edition a wish references is kept; offline serves stored Editions.
- [x] Edition, Edition-selection and exact-Release browser tests are updated to the new flow.

## Answer

- **Model.** `editions` rows have an id, their Album and a `kind`
  (`standard` or `unknown`); the names "Standard edition" and "Unknown
  edition" come from the kind. Each catalog Release has a nullable
  `edition_id`. Copies and Wishlist selections always reference an Edition
  and may name a Release. The `standard_editions`, `named_editions` and
  `wishlist_entries` tables, the Release `standard` flag and the
  album-level Library and Wishlist PUT routes are gone; the baseline
  migration was changed in place. `src/library/edition-derivation.ts` holds
  the derivation.
- **When it runs.** After every page of Release discovery and of a catalog
  refresh (`listCatalogReleases`), never on GET or render. Offline, the
  stored Editions are served.
- **Standard edition.** The fingerprint group with the earliest Official
  Release by date; dates compare at the precision they share, so "2026"
  ties with "2026-03-27". A tie, or no dated Official Release, goes to the
  group with the most Releases. Every other group and every Release without
  a fingerprint form the one Unknown edition.
- **Stable identity.** Each group keeps the id of the stored Edition it
  shares the most Releases with (greedy, largest overlap first). Found in
  review: a group that shares none takes a stored Edition of its kind, or
  else a stored Edition without Releases, before a new Edition is created.
  That keeps one Edition per kind when the Standard tracklist changes, and
  moves a selection saved before discovery (which goes to an Unknown
  edition with no Releases) into the derived Edition. Narrowed in the
  epic review: a group of another kind takes such an Unknown edition only
  before any Release has an Edition, so an emptied Unknown edition a Copy
  or wish keeps is never renamed into another Edition. A Copy or wish naming
  a Release follows it; an emptied Edition is kept while referenced and
  removed otherwise.
- **Saving.** `editionId: null` saves to the Album's Unknown edition,
  created while the Album has no Editions; an Album with Editions but no
  Unknown one answers 409 with a reload message.
- **UI.** Removed: the "Add edition" button, the "New Edition name" input,
  the per-Release Edition select, Edition suggestions, the "Ambiguous match"
  text and the unused named-Editions component. Release cards now say
  "Edition: Standard edition" in the existing muted text, a stopgap filed as
  [06](./06-choose-how-a-release-card-names-its-edition.md). Edition labels
  in the editor use the Edition name ("Add Standard edition to Library").
- **Follow-ups:** [05](./05-tell-apart-a-kept-emptied-edition.md) (an
  emptied Edition of a taken kind; a whole-Edition Copy changing kind with
  the Standard tracklist) and
  [06](./06-choose-how-a-release-card-names-its-edition.md).
