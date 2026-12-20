# 08: Preserve metadata provenance through refreshes

**Type:** implementation

**What to build:** Let collectors distinguish catalog facts, user corrections, local inferences, and unknown legacy values, and trust that refreshes will not erase or misattribute them.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Track provenance per metadata field as MusicBrainz, Discogs, user, locally inferred, or unknown; preserve source-specific identifiers and values separately when they disagree.
- [x] Show the origin of displayed metadata and use MusicBrainz as the default displayed value when both catalogs provide a field, otherwise use Discogs; retain source-specific fields separately.
- [x] Preserve user-provided values, other providers' values, and potentially user-corrected legacy values across refreshes, missing data, and provider failures.
- [x] Preserve legacy values with unknown provenance rather than inventing a source or treating them as safe to overwrite; do not add metadata editing controls.
- [x] Preserve existing data with append-only migrations, maintain offline behavior, and update directly conflicting project guidance.
- [x] Add focused tests for conflicting sources, user corrections, unknown legacy provenance, independent refresh failures, and displayed source attribution.

## Answer

Implemented in commits `92d5ace` and `a6cc161`: field-level source values and IDs, conservative refreshes, unknown legacy-value preservation, attribution display, and append-only migration coverage. Provider-neutral update helpers retain and display Discogs-only fields without replacing MusicBrainz-preferred facts; Discogs discovery itself remains in ticket 09.
