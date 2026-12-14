# 06: Classify catalog releases into editions

**What to build:** Discover releases for an album incrementally, suggest editions where the catalog supports them, and let the collector correct release associations and their format evidence.

**Blocked by:** 04: Manage named editions; 05: Correct released-format evidence.

**Status:** ready-for-agent

- [ ] Release and edition discovery is incremental, clearly indicates incomplete results and permits retry after failure; the collector can save an edition without choosing a specific release or waiting for the full list.
- [ ] Catalog metadata suggests standard or named edition associations only when supported; uncertain releases remain unclassified until confirmed or corrected by the collector.
- [ ] Releases can be assigned or reassigned to the correct edition later. Catalog-derived format evidence follows its source release, while owned formats, desired formats and user-supplied evidence remain unchanged.
- [ ] An edition can span multiple releases and supported formats. Unsupported source media remains unmapped, and missing evidence is shown as unknown rather than unavailable.
- [ ] Saved associations and corrections survive restart and offline use; unsaved edition metadata remains while another edition of the album is saved. Browser tests cover pagination, ambiguous matches, reassignment, evidence provenance and independent personal selections.
