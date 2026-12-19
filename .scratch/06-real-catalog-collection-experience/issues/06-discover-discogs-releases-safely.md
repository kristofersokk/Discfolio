# 06: Discover Discogs Releases safely

**Type:** implementation

**What to build:** Add optional Discogs Release discovery beside MusicBrainz without disrupting browsing or collection workflows when credentials, requests, or provider limits fail.

**Blocked by:** 01: Show metadata provenance and conflicts; existing `.scratch/05-collection-catalog-experience` tickets 09–11 must be reconciled with the superseding real-catalog decisions.

**Status:** needs-info

- [ ] Use server-side credentials and independent Discogs pagination, freshness, retry, rate-limit, and failure states.
- [ ] Preserve and display MusicBrainz, Discogs, and user-corrected source values separately.
- [ ] Retain provider relationships and source identities, including explicit MusicBrainz-to-Discogs Release links.
- [ ] Keep MusicBrainz browsing and saved collection workflows usable without credentials or while Discogs fails.
- [ ] Display required Discogs attribution beside Discogs data and the application trademark disclaimer once current conditions are verified.
- [ ] Do not rely on Discogs artwork or assume indefinite offline Discogs metadata retention.
- [ ] Add controlled provider tests for independent pages, retries, failures, explicit links, pagination, provenance, and missing credentials.

## Comments

- The Discogs developer documentation returned HTTP 403 on 2026-12-19, so
  current endpoint, authentication, and rate-limit requirements could not
  be verified. The published API terms still contain the six-hour freshness
  and storage restrictions described in the research. Do not assume those
  conditions are resolved; obtain current provider guidance before relying
  on the integration or retaining its data.
