# 09: Discover Discogs Releases safely

**Type:** implementation

**What to build:** Let collectors inspect Discogs Release candidates alongside MusicBrainz without confusing ambiguous matches for confirmed identities or making MusicBrainz depend on Discogs.

**Blocked by:** 08: Preserve metadata provenance through refreshes.

**Status:** ready-for-agent

- [ ] Discover paginated Discogs candidates from a valid MusicBrainz Release Group master link, and permit an explicit candidate search when that link is absent.
- [ ] Automatically use a Discogs Release identity only for exactly one valid, non-conflicting MusicBrainz Release relationship; treat multiple, invalid, or conflicting links as ambiguous and never guess a match from names, barcodes, or catalog numbers.
- [ ] Keep Discogs pagination, retries, freshness, and failures independent of MusicBrainz; report incomplete and ambiguous results honestly without blocking MusicBrainz browsing.
- [ ] Keep credentials server-side and out of client responses and logs; use an independent shared request queue of no more than one request per second initially, honor stricter limits, and back off on rate limiting.
- [ ] Attribute Discogs values, show its required data notice and trademark disclaimer, distinguish source-provided Repress/Reissue tags and format text from inference, and do not use Discogs artwork.
- [ ] Preserve MusicBrainz and offline workflows when Discogs is unavailable; add controlled-response tests for link validity/ambiguity, pagination, rate limits, credentials, failures, attribution, and retries.
