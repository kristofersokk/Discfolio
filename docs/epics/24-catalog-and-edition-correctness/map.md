# 24: Catalog and Edition correctness — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 waits for 01 because both change the baseline; 05 waits for 02 because it may add a migration; 06 waits for 03 because both change `src/catalog/musicbrainz.ts`; 07 to 11 all change derivation and run in order.
- [01](./issues/01-name-the-table-checks-on-the-entities.md): Table checks are named and declared on the entities, written in the form MikroORM reads back; `TABLE_CHECKS` is gone
- [02](./issues/02-map-the-release-discovery-album-relation.md): Release discovery maps its Album as a one-to-one primary key that cascades, so the baseline test has no exceptions
- [03](./issues/03-use-strict-mbids-and-drop-release-level-types.md): The narrowed schemas use the generated `zMbid`, which also accepts the version 3 MBIDs that MusicBrainz still has; classifications come only from the Release Group
- [04](./issues/04-measure-the-release-browse.md): MusicBrainz ends Release browse pages near 500 tracks and answers in about 0.6 seconds, so the page size stays 100 and the budget 8 seconds, both pinned by a test
- [05](./issues/05-show-musicbrainz-none-values.md): An empty barcode is stored as an empty string ("No barcode"), null stays unknown; Packaging `None` reads "No packaging" and has no card chip; Packaging is no longer inferred from format descriptions
- [06](./issues/06-treat-dropped-list-items-as-incomplete.md): A dropped Release, label or release event marks discovery incomplete, and a label or release event list that lost an item is unknown, so the stored one stays; an invalid required ID drops only its list item
- [07](./issues/07-remove-unreferenced-editions-in-one-statement.md): Derivation flushes first, then removes unused derived Editions with one delete that checks for Releases, Copies and wishes
- [08](./issues/08-move-whole-edition-copies-with-their-kind.md): A whole-Edition Copy or wish follows the Standard or Unknown kind to the Edition that has it now; an Edition kept by entries naming Releases the Album no longer has shows a note; same derived names are numbered
- [09](./issues/09-keep-a-renamed-edition-while-empty.md): Derivation keeps an unused Edition that has a rename, and no view lists it; its Releases find it again, also after an undone move, and giving its name to another Edition removes it
- [10](./issues/10-tell-derived-names-apart-from-collector-names.md): A collector's name wins, and a derived name that matches it gets its track count, country or date, or a number; hidden renames do not count until their Edition returns
- [11](./issues/11-count-tracks-in-edition-names.md): Edition names and `track_count` use the track count most of the Releases show; Editions stored with recording counts are found by either count and keep their renames, Copies and wishes
- [17](./issues/17-move-a-release-to-the-album-that-lists-it.md): A Release stored under another Album moves to the browsed Album when its own Release Group is that Album; Copies, wishes and the collector's move of it stay in the old Album

## Issue order

| Ticket                                                                                                                          | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Name the table checks on the entities](./issues/01-name-the-table-checks-on-the-entities.md)                               | None       | resolved     |
| [02: Map the Release discovery Album relation](./issues/02-map-the-release-discovery-album-relation.md)                         | 01         | resolved     |
| [03: Use strict MBIDs and drop Release-level types](./issues/03-use-strict-mbids-and-drop-release-level-types.md)               | None       | resolved     |
| [04: Measure the Release browse](./issues/04-measure-the-release-browse.md)                                                     | None       | resolved     |
| [05: Show MusicBrainz "none" values](./issues/05-show-musicbrainz-none-values.md)                                               | 02         | resolved     |
| [06: Treat dropped list items as incomplete](./issues/06-treat-dropped-list-items-as-incomplete.md)                             | 03         | resolved     |
| [07: Remove unreferenced Editions in one statement](./issues/07-remove-unreferenced-editions-in-one-statement.md)               | None       | resolved     |
| [08: Move whole-Edition Copies with their kind](./issues/08-move-whole-edition-copies-with-their-kind.md)                       | 07         | resolved     |
| [09: Keep a renamed Edition while empty](./issues/09-keep-a-renamed-edition-while-empty.md)                                     | 08         | resolved     |
| [10: Tell derived names apart from collector names](./issues/10-tell-derived-names-apart-from-collector-names.md)               | 09         | resolved     |
| [11: Count tracks in Edition names](./issues/11-count-tracks-in-edition-names.md)                                               | 10         | resolved     |
| [12: Drop the Release scope of classifications](./issues/12-drop-the-release-scope-of-classifications.md)                       | 03         | needs-triage |
| [13: Retry busy MusicBrainz answers longer](./issues/13-retry-busy-musicbrainz-answers-longer.md)                               | 04         | needs-triage |
| [14: Treat dropped credits and label fields as incomplete](./issues/14-treat-dropped-credits-and-label-fields-as-incomplete.md) | 06         | needs-triage |
| [15: Keep a save from failing on a locked database](./issues/15-keep-a-save-from-failing-on-a-locked-database.md)               | 07         | needs-triage |
| [16: Notice Releases that an Album no longer has](./issues/16-notice-releases-that-an-album-no-longer-has.md)                   | 08         | needs-triage |
| [17: Move a Release to the Album that lists it now](./issues/17-move-a-release-to-the-album-that-lists-it.md)                   | 11         | resolved     |
| [18: Show a Copy whose Release moved to another Album](./issues/18-show-a-copy-whose-release-moved-to-another-album.md)         | 17         | needs-triage |
| [19: Refuse a save from an out-of-date Edition dialog](./issues/19-refuse-a-save-from-an-out-of-date-edition-dialog.md)         | 08         | needs-triage |
| [20: Treat an incomplete discovery as fresh for a while](./issues/20-treat-an-incomplete-discovery-as-fresh-for-a-while.md)     | 06         | needs-triage |
| [21: Say when search or a discography lost an item](./issues/21-say-when-search-or-a-discography-lost-an-item.md)               | 06         | needs-triage |
