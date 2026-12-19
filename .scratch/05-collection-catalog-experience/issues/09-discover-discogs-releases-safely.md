# 09: Discover Discogs Releases safely

**Type:** implementation

**What to build:** Let collectors inspect Discogs Release candidates alongside MusicBrainz without confusing ambiguous matches for confirmed identities or making MusicBrainz depend on Discogs.

**Blocked by:** 08: Preserve metadata provenance through refreshes.

**Status:** resolved

**Superseding scope:** Epic 06 ticket 06 owns discovery. Follow its
[spec](../../06-real-catalog-collection-experience/spec.md): a unique,
well-supported heuristic match is allowed by ticket 08, while ambiguous or
conflicting explicit links must not be automatically selected. Discogs
freshness and storage conditions must be verified; do not assume indefinite
offline retention.

- [ ] Discover paginated Discogs candidates from a valid MusicBrainz Release Group master link, and permit an explicit candidate search when that link is absent.
- [ ] Treat multiple, invalid, or conflicting explicit Release links as ambiguous; leave cross-source reconciliation to epic 06 ticket 08.
- [ ] Keep Discogs pagination, retries, freshness, and failures independent of MusicBrainz; report incomplete and ambiguous results honestly without blocking MusicBrainz browsing.
- [ ] Keep credentials server-side and out of client responses and logs; use an independent shared request queue of no more than one request per second initially, honor stricter limits, and back off on rate limiting.
- [ ] Attribute Discogs values, show its required data notice and trademark disclaimer, distinguish source-provided Repress/Reissue tags and format text from inference, and do not use Discogs artwork.
- [ ] Preserve MusicBrainz and offline workflows when Discogs is unavailable; add controlled-response tests for link validity/ambiguity, pagination, rate limits, credentials, failures, attribution, and retries.

## Answer

Resolved by supersession, not by implementing Discogs Release discovery in
Epic 05. Epic 06 ticket 06 now owns that scope and remains blocked by its
terms and Release-access verification ticket, [Epic 06 ticket 10](../../06-real-catalog-collection-experience/issues/10-verify-discogs-api-terms-and-access.md).
No Release-discovery integration is enabled while that gate is unresolved.
