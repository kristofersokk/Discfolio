# 06: Real catalog collection experience — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope and preserves existing collection,
  Edition, Release, offline, provenance, and source-identity behavior.
- The approved implementation tickets are vertical slices; ticket 09 extends
  the already completed or in-progress catalog work in epic 05 only through
  verified real demo data, not as a repeat implementation.
- Existing implementation tickets in epic 05 should be reconciled with the
  superseding decisions in the spec, but their current claim and resolution
  statuses remain unchanged.
- Ticket 06 gates provider discovery and must reconcile existing Discogs
  discovery work before it starts implementation.
- Ticket 01 is resolved: metadata provenance and conflicts are inspectable
  for catalog items (`ticket/06-01`, integrated in `646880c`).
- Ticket 03 is resolved: catalog search pages now persist and refresh
  independently without changing collection data (`ticket/06-03`, commits
  `844120a` and `3ed993f`).
- [Ticket 05](./issues/05-clarify-release-cards-and-region-filtering.md) is
  resolved: concise Release summaries, original format text, separate
  Packaging and Edition suggestions, expandable notes, and Discogs-aware
  attribution ship in `e4fb1ad`.
- Ticket status and blockers are authoritative; start with the first open,
  unblocked, unclaimed ticket in issue order.

## Issue order

| Ticket                                                                                                                                | Blocked by                    | Status          |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | --------------- |
| [01: Show metadata provenance and conflicts](./issues/01-show-metadata-provenance-and-conflicts.md)                                   | None                          | resolved        |
| [02: Show verified Artist identities and permitted images](./issues/02-show-verified-artist-identities-and-images.md)                 | 01                            | resolved        |
| [03: Cache and refresh search results](./issues/03-cache-and-refresh-search-results.md)                                               | None                          | resolved        |
| [04: Preserve artwork and Edition controls during navigation](./issues/04-preserve-artwork-and-edition-controls-during-navigation.md) | 01                            | resolved        |
| [05: Clarify Release cards and region filtering](./issues/05-clarify-release-cards-and-region-filtering.md)                           | 01                            | resolved        |
| [06: Discover Discogs Releases safely](./issues/06-discover-discogs-releases-safely.md)                                               | 01; existing 05 tickets 09–11 | claimed         |
| [07: Save Discogs-only Releases to a collection](./issues/07-save-discogs-only-releases-to-a-collection.md)                           | 06                            | ready-for-agent |
| [08: Reconcile cross-source Releases safely](./issues/08-reconcile-cross-source-releases-safely.md)                                   | 06, 07                        | ready-for-agent |
| [09: Replace the demo with a verified real catalog](./issues/09-replace-demo-with-a-verified-real-catalog.md)                         | 02, 05, 06, 07, 08            | ready-for-agent |
