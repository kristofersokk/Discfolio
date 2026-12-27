# 24: Catalog and Edition correctness

Status: resolved

## Problem Statement

Earlier epics left correctness gaps in the schema, the MusicBrainz parsing and Edition derivation. The migration generator misreads unnamed table-level `CHECK` constraints and proposes needless rebuilds, and the Release discovery entity omits a foreign key that the baseline has. The narrowed MusicBrainz schemas accept IDs and Release-level types that MusicBrainz never sends. The Release browse fetches up to 100 Releases with recordings within a budget set for small searches, never measured. "No barcode", "no catalog number" and "no packaging" are shown as unknown or as "None". A dropped Release or label item can make an incomplete list look complete. Derivation can show two Editions with the same name, lose a collector's rename, count recordings instead of tracks, and answer 500 when a save races its cleanup.

## Solution

Declare the table checks and the Release discovery relation on the entities, so the generator and the baseline agree. Use the strict generated MBID schema and drop the Release-level classification. Measure the Release browse and size its budget or page from the result. Keep MusicBrainz's "none" values apart from unknown ones. Treat every dropped list item as incomplete. Let whole-Edition Copies and wishes follow their Edition's kind, keep renamed Editions while empty, tell derived names apart from collector names, count tracks, and remove unreferenced Editions in one statement.

## User Stories

1. As a developer, I want `npm run db:migration:create` to propose no changes when the entities have not changed, so that migrations stay meaningful.
2. As a developer, I want the entities to describe the whole baseline schema, so that the baseline test needs no exceptions.
3. As a developer, I want the MusicBrainz schemas to accept only what MusicBrainz sends, so that bad data is caught early.
4. As the user, I want Release discovery and refreshes to finish for Albums with many Releases, so that popular Albums are not left partial.
5. As the user, I want "No barcode", "No catalog number" and "No packaging" shown when the Release has none, so that I can tell them from unknown details.
6. As the user, I want Release cards to show only Packaging that MusicBrainz lists, so that a card and the metadata table agree.
7. As the user, I want an Album's Releases, labels and release events marked incomplete when part of a MusicBrainz answer was dropped, so that I never trust a partial list.
8. As the user, I want a Copy or wish of a whole Standard or Unknown edition to stay with that kind of Edition, so that it never shows as another Edition without telling me.
9. As the user, I want never to see two Editions of an Album with the same name, so that I can tell them apart.
10. As the user, I want my Edition names kept when the Edition's Releases leave and come back, so that my corrections are not lost.
11. As the user, I want Edition names to count the tracks that Release cards show, so that the numbers agree.
12. As the user, I want saving to an Edition never to fail because a refresh ran at the same time, so that I do not see errors.

## Implementation Decisions

- 01: Name the table-level checks (`constraint … check (…)`) in the baseline, declare them on the entities, and drop the generator's `TABLE_CHECKS` workaround (09/07).
- 02: `ReleaseDiscoveryEntity` maps the Album relation with cascade update and delete; the baseline test's foreign-key exception goes (09/08).
- 03: Test fixtures move to version 4 MBIDs and the narrowed schemas use the generated `zMbid`; Release search results are no longer classified by Release-level `primary-type` and `secondary-types` (10/06).
- 04: Time a live Release browse for an Album with many Releases, check whether MusicBrainz shortens pages that include recordings, then raise this request's budget, lower its page size, or both. Needs network (10/07).
- 05: An empty barcode is stored as "no barcode", apart from an unknown barcode, and shown as "No barcode"; `[none]` stays "No catalog number"; Packaging `None` shows as "No packaging" in the metadata table and is hidden on Release cards; the Packaging inference from format descriptions is dropped (10/10).
- 06: A Release dropped from a browse page marks discovery incomplete; a `label-info` or `release-events` list with dropped items does not replace a complete stored list; a test pins the existing conservative handling of Release Group releases (10/12).
- 07: Unreferenced Editions without Releases are removed with one statement that checks for references, so a concurrent save cannot fail it (11/12).
- 08: A whole-Edition Copy or wish (glossary) follows its kind: when its Edition empties and another Edition holds that kind, it moves there and the emptied Edition is removed. A Copy or wish that names a Release stays with that Release's Edition; an Edition kept only by such Copies shows a note that its Releases are no longer listed (11/05).
- 09: A renamed Edition is kept while empty, hidden from the Album page while it has no Releases, Copies or wishes; derivation reuses it when Releases come back (11/09).
- 10: When a derived name matches a collector's rename or a collector-made Edition's name, the collector's name wins and the derived Edition is told apart by the derived rules (track count, country, date) (11/10).
- 11: Edition names and `track_count` count tracks from the Releases, matching Release cards, instead of recordings (11/11).
- 17: A Release that MusicBrainz moved to another saved Album moves to the Album that lists it now; Copies and wishes that name it stay where they are (24/16).

## Testing Decisions

- Schema tickets (01, 02) are checked by `tests/baseline-migration.test.ts` with no exceptions, and by `npm run db:migration:create` proposing nothing on an unchanged tree.
- Parsing tickets (03, 05, 06) are tested through the MusicBrainz client's public functions with fixtures, one test per case. Prior art: the existing album search and Release discovery tests.
- 04 records its measurements in the Answer; no test reaches the network.
- Derivation tickets (07 to 11) are tested through `deriveEditions` and the collection actions with a test database, one scenario per rule; 07 includes a test that a reference added between loading and removing keeps the Edition. Prior art: the existing derived Edition tests.

## Out of Scope

- Upgrading `@hey-api/openapi-ts` (10/05, won't fix until a release supports TypeScript 7).
- UI redesigns beyond the wording in 05 and the note in 08.

## Further Notes

Decided in the follow-up triage grilling on 2026-12-25. Each ticket replaces a follow-up, named in brackets above; the follow-ups were resolved at triage on 2026-12-26. 01 and 02 both change the baseline, 05 may add a migration, and 07 to 11 all change derivation, so those run in order. 17 was added on 2026-12-27 with the user, from a bug found in 08.
