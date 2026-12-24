# 10: Decide how to show MusicBrainz "none" values

**Type:** follow-up

Found while building [04](./04-store-and-show-release-identification-details.md).
MusicBrainz tells "nobody entered this" apart from "this Release has none" in
a few identification details, and 04 stores them as they come or as unknown:

- an empty `barcode` means the Release has no barcode, but 04 stores it as
  unknown (null), like a missing one;
- a catalog number of `[none]` means the label printed none; 04 stores it as
  is, and the metadata table shows "no catalog number";
- Packaging `None` (common for Digital Media) is stored and shown as
  "Packaging: None".

Release cards also still infer packaging from format descriptions (such as
"Gatefold") when MusicBrainz has no Packaging, so a card can show a packaging
that the metadata table lists as unknown. MusicBrainz format descriptions are
medium formats such as `12" Vinyl`, so the inference rarely applies to real
data.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide whether "no barcode" should be kept apart from an unknown barcode,
      and how cards and metadata tables word Packaging `None` and `[none]`.
- [ ] Decide whether to drop the packaging inference now that MusicBrainz
      Packaging is stored.

## Comments

- From [11/08](../../11-derived-editions/issues/08-show-packaging-none-as-no-packaging.md),
  closed as a duplicate: with the chip design, digital Releases whose
  MusicBrainz Packaging is "None" show a "None" Packaging chip, which reads
  like missing data next to the dashed "Unknown" chip. The demo's No Jacket
  Required and Utgard digital Releases show it.

- 2026-12-25: Decided in the follow-up triage; replaced by [24/05](../../24-catalog-and-edition-correctness/issues/05-show-musicbrainz-none-values.md), which resolves this issue.
