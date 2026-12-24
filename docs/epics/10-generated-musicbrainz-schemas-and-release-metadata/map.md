# 10: Generated MusicBrainz schemas and Release metadata — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- Tooling first, then a behaviour-preserving client switch, then the new
  metadata in two slices. The metadata slices both change the baseline
  migration and the Release entity, so they run in order.
- [01](./issues/01-generate-zod-schemas-from-musicbrainz-openapi.md#answer):
  `npm run musicbrainz:download` saves the apis.io files to
  `openapi/musicbrainz/apis-io/`. `npm run musicbrainz:generate` merges them,
  applies `openapi/musicbrainz/overlay.yml` (a JSON Merge Patch) and writes
  `src/catalog/musicbrainz-schemas.gen.ts` with `@hey-api/openapi-ts`. A test
  fails when the module is stale. Follow-up 05 awaits triage.
- [02](./issues/02-validate-musicbrainz-responses-with-generated-schemas.md#answer):
  each request in `src/catalog/musicbrainz.ts` is a definition of its `inc`
  and a schema narrowed from the generated one, declared above the function
  that sends it. `src/catalog/musicbrainz-response.ts` parses leniently: an
  invalid value is dropped and logged, and the response fails only when a
  required top-level field is missing. Follow-up 06 awaits triage.
- [03](./issues/03-store-and-show-discs-tracks-and-tracklist-fingerprint.md#answer):
  discovery browses Releases by Release Group, 100 at a time, with
  recordings. `catalog_releases` gains `discs`, `track_count` (both also
  catalog values with provenance) and `tracklist_fingerprint`, a sorted
  JSON array of recording MBIDs, null when a disc lists no tracks. Follow-ups
  07–09 await triage.
- [04](./issues/04-store-and-show-release-identification-details.md#answer):
  `catalog_releases` gains `packaging`, `disambiguation`, `barcode`,
  `labels`, `release_events` and `quality`, catalog values with provenance;
  empty MusicBrainz values are unknown. The metadata table shows them, with
  unknown rows. Release cards, chosen with the user (which also resolves
  [09](./issues/09-choose-the-release-card-disc-summary-design.md#answer)),
  show the disambiguation as a badge and the disc count, formats, tracks,
  Packaging and classifications as icon chips in place of the format line.
  Follow-ups 10 and 11 await triage.
- [08](./issues/08-count-dropped-list-items-in-lenient-parsing.md#answer):
  `receivedCount` and `droppedFields` in `src/catalog/musicbrainz-response.ts`
  tell what lenient parsing dropped. Paging adds the received count; a
  dropped disc makes the media unknown, and a dropped track, pregap or data
  track list the disc's track count, total and fingerprint; an eligibility
  page with a dropped Release is unknown. Follow-up 12 awaits triage.

## Issue order

| Ticket                                                                                                                                       | Blocked by | Status       |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Generate Zod schemas from the MusicBrainz OpenAPI files](./issues/01-generate-zod-schemas-from-musicbrainz-openapi.md)                  | None       | resolved     |
| [02: Validate MusicBrainz responses with the generated schemas](./issues/02-validate-musicbrainz-responses-with-generated-schemas.md)        | 01         | resolved     |
| [03: Store and show discs, track counts and the tracklist fingerprint](./issues/03-store-and-show-discs-tracks-and-tracklist-fingerprint.md) | 02         | resolved     |
| [04: Store and show Release identification details](./issues/04-store-and-show-release-identification-details.md)                            | 03         | resolved     |
| [05: Revisit the schema generator workarounds](./issues/05-revisit-the-schema-generator-workarounds.md)                                      | None       | wontfix      |
| [06: Drop the pre-schema leniencies from the narrowed schemas](./issues/06-drop-pre-schema-leniencies-from-narrowed-schemas.md)              | None       | needs-triage |
| [07: Measure the Release browse against MusicBrainz](./issues/07-measure-the-release-browse-against-musicbrainz.md)                          | None       | needs-triage |
| [08: Count dropped list items in lenient parsing](./issues/08-count-dropped-list-items-in-lenient-parsing.md)                                | None       | resolved     |
| [09: Choose the Release card disc summary design](./issues/09-choose-the-release-card-disc-summary-design.md)                                | None       | resolved     |
| [10: Decide how to show MusicBrainz "none" values](./issues/10-decide-how-to-show-musicbrainz-none-values.md)                                | None       | needs-triage |
| [11: Keep the Release actions menu beside long titles on phones](./issues/11-keep-the-release-actions-menu-beside-long-titles.md)            | None       | needs-triage |
| [12: Treat other dropped list items as incomplete](./issues/12-treat-other-dropped-list-items-as-incomplete.md)                              | None       | needs-triage |
