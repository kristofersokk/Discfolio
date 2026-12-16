# 03: Optionally select exact Releases

**Type:** implementation

**Status:** ready-for-agent

**What to build:** Let collectors optionally drill into exact catalog Releases
after choosing an Edition. The picker must keep Unclassified Releases visible,
allow unknown-Format Releases, treat a multi-Format Release as one selection,
and avoid creating an unspecified entry unless the collector deliberately adds
both.

**Blocked by:** 02: Record Edition selections in Library and Wishlist

- [ ] Release drill-down is available from the selected Edition.
- [ ] Only Releases associated with the selected Edition are offered, plus
      Unclassified Releases.
- [ ] Unclassified and unknown-Format Releases can be selected without guessing.
- [ ] Multiple exact Releases can be selected before saving.
- [ ] A multi-Format Release is stored as one whole Release selection.
- [ ] Selecting a specific Release does not silently create an unspecified
      entry.
- [ ] A collector can deliberately save both a specific Release and an
      unspecified entry.
