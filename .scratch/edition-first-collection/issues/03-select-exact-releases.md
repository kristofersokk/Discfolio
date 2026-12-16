# 03: Optionally select exact Releases

**Type:** implementation

**Status:** resolved

**What to build:** Let collectors optionally drill into exact catalog Releases
after choosing an Edition. The picker must keep Unclassified Releases visible,
allow unknown-Format Releases, treat a multi-Format Release as one selection,
and avoid creating an unspecified entry unless the collector deliberately adds
both.

**Blocked by:** 02: Record Edition selections in Library and Wishlist

- [x] Release drill-down is available from the selected Edition.
- [x] Only Releases associated with the selected Edition are offered, plus
      Unclassified Releases.
- [x] Unclassified and unknown-Format Releases can be selected without guessing.
- [x] Multiple exact Releases can be selected before saving.
- [x] A multi-Format Release is stored as one whole Release selection.
- [x] Selecting a specific Release does not silently create an unspecified
      entry.
- [x] A collector can deliberately save both a specific Release and an
      unspecified entry.

## Answer

The Edition picker supports selecting multiple exact Releases, including
Unclassified and unknown-Format entries, without creating an unspecified
selection implicitly. Focused API and browser tests cover deliberate mixed
selections.
