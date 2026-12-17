# 11: Resolve cross-source duplicates safely

**Type:** implementation

**What to build:** Keep a collector's saved data intact when MusicBrainz and Discogs later identify Releases as related, and require explicit consent whenever reconciliation could combine collection records.

**Blocked by:** 10: Save Discogs-only Releases to a collection.

**Status:** ready-for-agent

- [ ] Automatically link an existing Discogs-only Release to a later unambiguous MusicBrainz identity only when at most one record has saved collection data.
- [ ] When both records have saved Copies, Wishlist selections, or Edition assignments, show a duplicate and offer a previewed, explicitly confirmed merge; support cancellation without changing either record.
- [ ] Resolve conflicting Edition assignments explicitly and update references atomically; preserve every Copy, distinct Wishlist selection, added date, user correction, source value, and source identity without silent deduplication.
- [ ] Never suggest or perform a merge for ambiguous or conflicting links; if a previously used link becomes missing or ambiguous, retain saved associations and flag uncertainty rather than silently splitting data.
- [ ] Stop presenting Discogs details as a confirmed match while a link is uncertain, and add tests for one/both saved sides, conflicting Editions, cancellation, merge preservation, and later ambiguity.
