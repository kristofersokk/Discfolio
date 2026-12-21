# 10: Generated MusicBrainz schemas and Release metadata — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- Tooling first, then a behaviour-preserving client switch, then the new
  metadata in two slices. The metadata slices both change the baseline
  migration and the Release entity, so they run in order.

## Issue order

| Ticket                                                                                                                                       | Blocked by | Status          |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Generate Zod schemas from the MusicBrainz OpenAPI files](./issues/01-generate-zod-schemas-from-musicbrainz-openapi.md)                  | None       | claimed         |
| [02: Validate MusicBrainz responses with the generated schemas](./issues/02-validate-musicbrainz-responses-with-generated-schemas.md)        | 01         | ready-for-agent |
| [03: Store and show discs, track counts and the tracklist fingerprint](./issues/03-store-and-show-discs-tracks-and-tracklist-fingerprint.md) | 02         | ready-for-agent |
| [04: Store and show Release identification details](./issues/04-store-and-show-release-identification-details.md)                            | 03         | ready-for-agent |
