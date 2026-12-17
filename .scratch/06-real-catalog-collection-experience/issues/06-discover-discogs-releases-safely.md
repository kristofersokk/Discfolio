# 06: Discover Discogs Releases safely

**Type:** implementation

**What to build:** Add optional Discogs Release discovery beside MusicBrainz without disrupting browsing or collection workflows when credentials, requests, or provider limits fail.

**Blocked by:** 01: Show metadata provenance and conflicts; existing `.scratch/05-collection-catalog-experience` tickets 09–11 must be reconciled with the superseding real-catalog decisions.

**Status:** ready-for-agent

- [ ] Use server-side credentials and independent Discogs pagination, freshness, retry, rate-limit, and failure states.
- [ ] Preserve and display MusicBrainz, Discogs, and user-corrected source values separately.
- [ ] Retain provider relationships and source identities, including explicit MusicBrainz-to-Discogs Release links.
- [ ] Keep MusicBrainz browsing and saved collection workflows usable without credentials or while Discogs fails.
- [ ] Display required Discogs attribution beside Discogs data and the application trademark disclaimer once current conditions are verified.
- [ ] Do not rely on Discogs artwork or assume indefinite offline Discogs metadata retention.
- [ ] Add controlled provider tests for independent pages, retries, failures, explicit links, pagination, provenance, and missing credentials.

