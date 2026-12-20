# 07: Present Editions and Releases Edition-first

**Type:** implementation

**Status:** resolved

**What to build:** Replace the Album detail catalog presentation with Edition
cards that lead with the standard Edition, follow with named Editions sorted
alphabetically, and use Edition artwork with Album artwork as fallback. Present
catalog results in a clearly named Releases section with All, Format, and
Unknown tabs.

**Blocked by:** 02: Record Edition selections in Library and Wishlist, 05: Discover Releases on Album visits

- [x] Edition cards show standard Edition first and named Editions alphabetically.
- [x] Edition artwork is used when known, otherwise Album artwork.
- [x] The catalog section is named Releases.
- [x] All, supported Format, and Unknown tabs are available.
- [x] Multi-Format Releases appear in every applicable Format tab.
- [x] Releases are newest-first with partial-date precision supported.
- [x] Missing or unparseable dates are last and ties use a consistent alphabetic
      order.
- [x] Confident catalog Editions are discoverable before they are saved.
- [x] Uncertain Releases remain unclassified and selectable.

## Answer

Album details now present Edition cards before the Releases catalog, use
Edition artwork with Album fallback, and provide All, Format, and Unknown
groups with deterministic newest-first ordering.
