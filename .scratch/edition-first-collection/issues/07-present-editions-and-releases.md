# 07: Present Editions and Releases Edition-first

**Type:** implementation

**Status:** ready-for-agent

**What to build:** Replace the Album detail catalog presentation with Edition
cards that lead with the standard Edition, follow with named Editions sorted
alphabetically, and use Edition artwork with Album artwork as fallback. Present
catalog results in a clearly named Releases section with All, Format, and
Unknown tabs.

**Blocked by:** 02: Record Edition selections in Library and Wishlist, 05: Discover Releases on Album visits

- [ ] Edition cards show standard Edition first and named Editions alphabetically.
- [ ] Edition artwork is used when known, otherwise Album artwork.
- [ ] The catalog section is named Releases.
- [ ] All, supported Format, and Unknown tabs are available.
- [ ] Multi-Format Releases appear in every applicable Format tab.
- [ ] Releases are newest-first with partial-date precision supported.
- [ ] Missing or unparseable dates are last and ties use a consistent alphabetic
      order.
- [ ] Confident catalog Editions are discoverable before they are saved.
- [ ] Uncertain Releases remain unclassified and selectable.
