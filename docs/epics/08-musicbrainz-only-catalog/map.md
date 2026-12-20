# 08: MusicBrainz-only catalog — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope; [ADR 0004](../../adr/0004-musicbrainz-only-catalog.md)
  records the decision.
- Discogs removal and reconciliation removal are one ticket: reconciliation is
  wired into the Discogs routes, so splitting them would mean rewiring code
  that is about to be deleted.
- Tickets run in order: product surfaces, then stored data, then docs and the
  final search for leftovers.
- [01](./issues/01-remove-discogs-from-the-product.md#answer): every Discogs
  product surface and reconciliation is deleted. Release cards keep the
  `uncertain` flag for Edition classification and its "Ambiguous match" line
  (see the user's choice below). Stored Discogs values still show as a "Discogs" origin in metadata
  tables, and old Discogs saves keep the title "Discogs Release", until 02.
- [02](./issues/02-keep-discogs-only-copies-and-wishes-as-edition-and-format.md#answer):
  a new migration, 017, keeps Copies and wishes of Discogs-only Releases as
  Edition and Format (Standard edition when unassigned; a Copy with no Format
  evidence is removed; the user accepted this, see 04), merges wishes that
  meet on one Edition, then deletes Discogs-only Releases, every stored
  Discogs ID and value and every reconciliation entry, and recomputes
  displayed columns that held a Discogs value. The source-ID map keeps its `{ musicbrainz }`
  shape. Edition suggestions from format descriptors are gone.
- The user chose to keep the "Ambiguous match: confirm or correct the
  edition." line on Release cards: it comes from Edition classification of
  non-Official MusicBrainz Releases, not cross-source matching. Story 7 refers
  only to reconciliation flags. See the note in
  [01's Answer](./issues/01-remove-discogs-from-the-product.md#answer).
- [03](./issues/03-remove-discogs-configuration-and-docs.md#answer): no
  Discogs configuration was left after 01. Discogs research and the API
  reference are deleted; current docs describe a MusicBrainz-only product.
  The final search allows migration 017, its test, its `docs/database.md`
  paragraph and the browser-test guards that assert no Discogs text or
  requests.

## Issue order

| Ticket                                                                                                                                    | Blocked by | Status   |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Remove Discogs Releases and cross-source reconciliation from the product](./issues/01-remove-discogs-from-the-product.md)            | None       | resolved |
| [02: Keep Discogs-only Copies and wishes as Edition and Format](./issues/02-keep-discogs-only-copies-and-wishes-as-edition-and-format.md) | 01         | resolved |
| [03: Remove Discogs configuration and documentation](./issues/03-remove-discogs-configuration-and-docs.md)                                | 02         | resolved |
| [04: Triage Copies of Discogs-only Releases that had no Format](./issues/04-triage-discogs-copies-without-format-evidence.md)             | None       | wontfix  |
