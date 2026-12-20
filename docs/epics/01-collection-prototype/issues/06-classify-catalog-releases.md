# 06: Classify catalog releases into editions

**What to build:** Discover releases for an album incrementally, suggest editions where the catalog supports them, and let the collector correct release associations and their format evidence.

**Blocked by:** 04: Manage named editions; 05: Correct released-format evidence.

**Status:** resolved

- [x] Release and edition discovery is incremental, clearly indicates incomplete results and permits retry after failure; the collector can save an edition without choosing a specific release or waiting for the full list.
- [x] Catalog metadata suggests standard or named edition associations only when supported; uncertain releases remain unclassified until confirmed or corrected by the collector.
- [x] Releases can be assigned or reassigned to the correct edition later. Catalog-derived format evidence follows its source release, while owned formats, desired formats and user-supplied evidence remain unchanged.
- [x] An edition can span multiple releases and supported formats. Unsupported source media remains unmapped, and missing evidence is shown as unknown rather than unavailable.
- [x] Saved associations and corrections survive restart and offline use; unsaved edition metadata remains while another edition of the album is saved. Focused API coverage includes reassignment and independent personal selections.

## Answer

- Added paged MusicBrainz release discovery with supported-format mapping,
  unsupported-media filtering, retries, and cached offline fallback.
- Added persisted release associations and catalog-derived format evidence,
  including reassignment between standard and named editions.
- Added catalog release controls to the album detail view and explicit
  incomplete/offline status messaging.
- Verified migrations, release discovery, reassignment, browser flows,
  production build, lint, formatting and typechecking.
