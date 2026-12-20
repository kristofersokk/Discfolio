# 09: Replace the demo with a verified real catalog

**Type:** implementation

**What to build:** Replace the synthetic demo collection with an isolated, representative real-catalog demo that collectors can browse offline and maintainers can use for consistent visual review.

**Blocked by:** 02: Show verified Artist identities and permitted images; 05: Clarify Release cards and region filtering; 06: Discover Discogs Releases safely; 07: Save Discogs-only Releases to a collection; 08: Reconcile cross-source Releases safely.

**Status:** needs-info
**Blocked:** No verified real-catalog fixture and supporting identity evidence
are available. Do not generate or substitute a synthetic 100/50 collection.

- [ ] Seed approximately 100 Library Albums and 50 distinct Wishlist Albums with verified real catalog identities.
- [ ] Include varied genres, decades, Formats, and Edition characteristics, plus RAYE's _This Music May Contain Hope_ and Tom Misch's _Full Circle_ after identity verification.
- [ ] Do not invent Release or Edition data to reach target counts.
- [ ] Seed enough verified text for immediate offline browsing and load permitted metadata and artwork lazily under provider limits.
- [ ] Keep demo state isolated from real collection data.
- [ ] Document a smaller representative subset of Albums and Releases for visual review of standard, limited, gatefold, and other relevant cases.
- [ ] Add controlled fixture and browser coverage for counts, isolation, offline use, lazy loading, missing artwork, and representative catalog identities.

## Comments

- Blocked pending a verified real-catalog fixture set. The existing demo uses
  synthetic Albums and must not be replaced by invented identities or Release
  data merely to reach the target counts.
- MusicBrainz verification attempts are rate/availability constrained and
  repeated live seed work was not authorized for the default suite.
