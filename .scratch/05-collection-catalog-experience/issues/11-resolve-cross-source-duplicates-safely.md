# 11: Resolve cross-source duplicates safely

**Type:** implementation

**What to build:** Keep a collector's saved data intact when MusicBrainz and Discogs later identify Releases as related, using the epic 06 matching and reconciliation rules.

**Blocked by:** 10: Save Discogs-only Releases to a collection.

**Status:** resolved

**Superseding scope:** Epic 06 ticket 08 owns reconciliation. The
[epic 06 spec](../../06-real-catalog-collection-experience/spec.md)
supersedes the previous prohibition on heuristic matching and the requirement
to confirm every merge of two saved records.

- [ ] Automatically reconcile unique, sufficiently supported matches, including when both records contain saved collection data, under the epic 06 matching rules.
- [ ] Leave multiple eligible candidates separate and flag uncertainty; defer conflicting Edition assignments if both cannot be retained.
- [ ] Preserve and flag conflicting Edition assignments and update references atomically; preserve every Copy, distinct Wishlist selection, added date, user correction, source value, and source identity without silent deduplication.
- [ ] Never automatically merge ambiguous or conflicting links; if accepted evidence becomes conflicting or ambiguous, retain saved associations and flag uncertainty rather than silently splitting data.
- [ ] Stop presenting Discogs details as a confirmed match while a link is uncertain, and add tests for one/both saved sides, conflicting Editions, merge preservation, and later ambiguity.

## Answer

Resolved by supersession, not by implementing cross-source reconciliation in
Epic 05. Epic 06 ticket 08 owns this scope and depends on
[Epic 06 tickets 06 and 07](../../06-real-catalog-collection-experience/issues/06-discover-discogs-releases-safely.md),
which remain gated by provider access and terms verification. No reconciliation
behavior is enabled by this ticket.
