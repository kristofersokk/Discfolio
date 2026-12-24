# 05: Show MusicBrainz "none" values

**Type:** implementation

**What to build:** The decisions for [10/10](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/10-decide-how-to-show-musicbrainz-none-values.md). An empty barcode is stored as "no barcode", apart from an unknown (missing) barcode, and the metadata table shows "No barcode". A catalog number of `[none]` stays "No catalog number". Packaging `None` shows as "No packaging" in the metadata table and is hidden on Release cards, so digital Release cards get no "None" chip. Drop the Packaging inference from format descriptions such as "Gatefold". Existing stored Releases pick up the barcode change at their next refresh. Resolve 10/10 with this ticket.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Tests cover an empty, a missing and a present barcode, `[none]`, and Packaging `None`.
- [ ] No Release card shows a Packaging that MusicBrainz does not list.
- [ ] 10/10 is resolved.
