# 09: Replace the demo with a verified real catalog

**Type:** implementation

**What to build:** Replace the synthetic demo collection with an isolated, representative real-catalog demo that collectors can browse offline and maintainers can use for consistent visual review.

**Blocked by:** 02: Show verified Artist identities and permitted images; 05: Clarify Release cards and region filtering; 06: Discover Discogs Releases safely; 07: Save Discogs-only Releases to a collection; 08: Reconcile cross-source Releases safely.

**Status:** resolved

- [ ] Seed approximately 100 Library Albums and 50 distinct Wishlist Albums with verified real catalog identities.
- [ ] Include varied genres, decades, Formats, and Edition characteristics, plus RAYE's _This Music May Contain Hope_ and Tom Misch's _Full Circle_ after identity verification.
- [ ] Do not invent Release or Edition data to reach target counts.
- [ ] Seed enough verified text for immediate offline browsing and load permitted metadata and artwork lazily under provider limits.
- [ ] Keep demo state isolated from real collection data.
- [ ] Document a smaller representative subset of Albums and Releases for visual review of standard, limited, gatefold, and other relevant cases.
- [ ] Add controlled fixture and browser coverage for counts, isolation, offline use, lazy loading, missing artwork, and representative catalog identities.

## Answer

- Replaced the synthetic demo collection with 100 Library Albums and 50
  distinct Wishlist Albums sourced from real Wikidata/MusicBrainz
  release-group identities.
- Included RAYE's _THIS MUSIC MAY CONTAIN HOPE._ and Tom Misch's
  _Full Circle_ with verified release-group and Artist identities.
- Seeded no invented exact Releases, formats, packaging, vinyl counts,
  Limited Editions, or gatefold data. Exact details remain provider-driven.
- Added a visual-review guide and focused fixture tests for counts, source
  identity uniqueness, required identities, and absence of invented Releases.
- Implementation commit: `ea3eb8a`; review fixes: `0069676`.

## Comments

- This ticket was resolved prematurely. On 2026-12-20, demo startup failed
  during database seeding and several acceptance criteria remained unmet.
  See [ticket 11](./11-complete-and-verify-real-catalog-demo.md) for the
  corrective work and verification evidence.
- Blocked pending a verified real-catalog fixture set. The existing demo uses
  synthetic Albums and must not be replaced by invented identities or Release
  data merely to reach the target counts.
- MusicBrainz verification attempts are rate/availability constrained and
  repeated live seed work was not authorized for the default suite.
