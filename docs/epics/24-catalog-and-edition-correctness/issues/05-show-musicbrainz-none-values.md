# 05: Show MusicBrainz "none" values

**Type:** implementation

**What to build:** The decisions for [10/10](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/10-decide-how-to-show-musicbrainz-none-values.md). An empty barcode is stored as "no barcode", apart from an unknown (missing) barcode, and the metadata table shows "No barcode". A catalog number of `[none]` stays "No catalog number". Packaging `None` shows as "No packaging" in the metadata table and is hidden on Release cards, so digital Release cards get no "None" chip. Drop the Packaging inference from format descriptions such as "Gatefold". Existing stored Releases pick up the barcode change at their next refresh.

**Blocked by:** 02

**Status:** resolved

- [x] Tests cover an empty, a missing and a present barcode, `[none]`, and Packaging `None`.
- [x] No Release card shows a Packaging that MusicBrainz does not list.

## Answer

MusicBrainz's "none" values are stored as it sends them, named by `NO_BARCODE`
(an empty string), `NO_PACKAGING` (`None`) and `NO_CATALOG_NUMBER` (`[none]`)
in `src/library/release-details.ts`; null stays unknown. The barcode column
already allows an empty string, so the schema is unchanged. A stored Release
picks up "no barcode" at its next refresh.

- The metadata table shows "No barcode" and "No packaging"; a label still reads
  "no catalog number".
- A Release card has no Packaging chip for Packaging `None`, and "Unknown" when
  MusicBrainz lists none. The inference from format descriptions is gone.
- In the demo, McCartney III's test pressing has no barcode, as on MusicBrainz.
  The Australian No Jacket Required vinyl had an empty barcode in the fixture;
  MusicBrainz has it unknown, so it is null now.

Seen failing first: the empty-barcode test in `tests/release-metadata.test.ts`
(null instead of an empty string); the Packaging test in
`tests/release-order.test.ts` (a "None" chip); and
`tests/release-discovery-browser.app.test.ts` (an inferred "Gatefold" chip; the
run stopped there, so its "No packaging" and "No barcode" rows were not seen
failing). The test that `None` and `[none]` are stored as they come passed from
the start: it pins existing behavior.

Screenshots at 1280 and 390 px:

- Release cards: [1280](../screenshots/24-05/release-cards-1280.png),
  [390](../screenshots/24-05/release-cards-390.png)
- No packaging and no catalog number:
  [1280](../screenshots/24-05/no-packaging-metadata-1280.png),
  [390](../screenshots/24-05/no-packaging-metadata-390.png)
- No barcode: [1280](../screenshots/24-05/no-barcode-metadata-1280.png),
  [390](../screenshots/24-05/no-barcode-metadata-390.png)
