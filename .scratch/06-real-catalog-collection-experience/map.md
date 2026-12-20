# 06: Real catalog collection experience — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope and preserves existing collection,
  Edition, Release, offline, provenance, and source-identity behavior.
- The approved implementation tickets are vertical slices; ticket 09 extends
  the already completed or in-progress catalog work in epic 05 only through
  verified real demo data, not as a repeat implementation.
- Epic 05 tickets 09–11 have been reconciled with the superseding decisions
  here and resolved as superseded; no gated Discogs implementation was carried
  over.
- Ticket 10 resolved with GO; ticket 06 can begin provider discovery. Live
  Release credential verification remains an implementation smoke check.
- [Ticket 10](./issues/10-verify-discogs-api-terms-and-access.md) is resolved
  GO using the current terms and first-party endpoint documentation. Live
  credential verification remains a Ticket 06 smoke check.
- The spec now applies source-specific maximum staleness without a Discogs
  database schema change: current MusicBrainz behavior, six hours since fetch
  for Discogs API metadata, and no expiry for user-entered values. Discogs
  response fields stay in a short-lived in-memory API cache; saved Discogs-only
  Releases retain only their IDs in existing storage and re-fetch metadata on
  demand under the project assumption that public catalog entity IDs used by
  Discfolio are stable and persistable. Ticket 10 must document the assumption
  and report any explicit conflict in the current terms; a six-hour local age
  alone does not prove the terms' relative freshness requirement.
- Discogs API endpoint, authentication, pagination, rate-limit, and terms
  findings are maintained in
  [`docs/research/discogs-api/integration-reference.md`](../../docs/research/discogs-api/integration-reference.md).
  The initial read-only Artist search client does not resolve Release
  discovery or the terms' unresolved freshness and retention constraints;
  ticket 06 is specified and ready, but blocked by ticket 10.
- Ticket 01 is resolved: metadata provenance and conflicts are inspectable
  for catalog items (`ticket/06-01`, integrated in `646880c`).
- Ticket 03 is resolved: catalog search pages now persist and refresh
  independently without changing collection data (`ticket/06-03`, commits
  `844120a` and `3ed993f`).
- [Ticket 05](./issues/05-clarify-release-cards-and-region-filtering.md) is
  resolved: concise Release summaries, original format text, separate
  Packaging and Edition suggestions, expandable notes, and Discogs-aware
  attribution ship in `e4fb1ad`.
- [Ticket 09](./issues/09-replace-demo-with-a-verified-real-catalog.md) was
  resolved prematurely. Verification found that the demo does not start and
  several requirements remain incomplete; follow-up work is tracked in
  [ticket 11](./issues/11-complete-and-verify-real-catalog-demo.md).
- [Ticket 11](./issues/11-complete-and-verify-real-catalog-demo.md) is
  resolved: the demo now starts with constraint-safe seeded Copies, controlled
  real-catalog search/discography/Release filtering, lazy/offline placeholder
  behavior, representative verified Release fixtures, and a source-generated
  visual-review table in [docs/real-catalog-demo.md](../../docs/real-catalog-demo.md).
- Validation-baseline follow-up for pre-existing lint/format/test command
  failures is tracked in
  [ticket 12](./issues/12-triage-validation-baseline-failures.md) with
  `Status: needs-triage`.
- Demo verification debt for unverified Artist IDs and inability to verify
  live artwork is tracked in
  [ticket 13](./issues/13-triage-unverified-artist-ids-and-live-artwork.md)
  with `Status: needs-triage`.
- Ticket status and blockers are authoritative; start with the first open,
  unblocked, unclaimed ticket in issue order.

## Issue order

| Ticket                                                                                                                                | Blocked by         | Status       |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------ |
| [01: Show metadata provenance and conflicts](./issues/01-show-metadata-provenance-and-conflicts.md)                                   | None               | resolved     |
| [02: Show verified Artist identities and permitted images](./issues/02-show-verified-artist-identities-and-images.md)                 | 01                 | resolved     |
| [03: Cache and refresh search results](./issues/03-cache-and-refresh-search-results.md)                                               | None               | resolved     |
| [04: Preserve artwork and Edition controls during navigation](./issues/04-preserve-artwork-and-edition-controls-during-navigation.md) | 01                 | resolved     |
| [05: Clarify Release cards and region filtering](./issues/05-clarify-release-cards-and-region-filtering.md)                           | 01                 | resolved     |
| [10: Verify Discogs API terms and access](./issues/10-verify-discogs-api-terms-and-access.md)                                         | None               | resolved     |
| [06: Discover Discogs Releases safely](./issues/06-discover-discogs-releases-safely.md)                                               | None               | resolved     |
| [07: Save Discogs-only Releases to a collection](./issues/07-save-discogs-only-releases-to-a-collection.md)                           | 06                 | resolved     |
| [08: Reconcile cross-source Releases safely](./issues/08-reconcile-cross-source-releases-safely.md)                                   | 06, 07             | resolved     |
| [09: Replace the demo with a verified real catalog](./issues/09-replace-demo-with-a-verified-real-catalog.md)                         | 02, 05, 06, 07, 08 | resolved     |
| [11: Complete and verify the real-catalog demo](./issues/11-complete-and-verify-real-catalog-demo.md)                                 | 09                 | resolved     |
| [12: Triage validation baseline failures](./issues/12-triage-validation-baseline-failures.md)                                         | None               | needs-triage |
| [13: Triage unverified Artist IDs and live artwork](./issues/13-triage-unverified-artist-ids-and-live-artwork.md)                     | None               | needs-triage |
