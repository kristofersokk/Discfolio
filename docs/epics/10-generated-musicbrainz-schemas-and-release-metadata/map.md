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

## Issue order

| Ticket                                                                                                                                       | Blocked by | Status          |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Generate Zod schemas from the MusicBrainz OpenAPI files](./issues/01-generate-zod-schemas-from-musicbrainz-openapi.md)                  | None       | resolved        |
| [02: Validate MusicBrainz responses with the generated schemas](./issues/02-validate-musicbrainz-responses-with-generated-schemas.md)        | 01         | resolved        |
| [03: Store and show discs, track counts and the tracklist fingerprint](./issues/03-store-and-show-discs-tracks-and-tracklist-fingerprint.md) | 02         | ready-for-agent |
| [04: Store and show Release identification details](./issues/04-store-and-show-release-identification-details.md)                            | 03         | ready-for-agent |
| [05: Revisit the schema generator workarounds](./issues/05-revisit-the-schema-generator-workarounds.md)                                      | None       | needs-triage    |
| [06: Drop the pre-schema leniencies from the narrowed schemas](./issues/06-drop-pre-schema-leniencies-from-narrowed-schemas.md)              | None       | needs-triage    |
