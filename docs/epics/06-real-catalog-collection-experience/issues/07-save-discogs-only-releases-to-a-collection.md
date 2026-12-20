# 07: Save Discogs-only Releases to a collection

**Type:** implementation

**What to build:** Let collectors save a pressing found only in Discogs to their Library or Wishlist while retaining its Discogs identity and re-fetching source details as needed.

**Blocked by:** 06: Discover Discogs Releases safely.

**Status:** resolved

- [ ] Add clear Release and collection actions for Discogs-only Releases.
- [ ] Retain the selected Discogs Release ID in the existing source-identity field under the documented public-catalog-ID assumption; do not add database schema or migration changes or fabricate a MusicBrainz identity.
- [ ] Re-fetch Discogs metadata on demand through the API layer instead of persisting API response fields; apply its six-hour maximum age and do not show stale metadata while offline or after a failed refresh.
- [ ] Show fresh Discogs format descriptions, notes, Edition suggestions, and attribution while available; keep API values transient and persist only values the user explicitly enters or corrects as user-authored metadata.
- [ ] Do not automatically create or assign an Edition from Discogs format tags.
- [ ] Add browser and integration coverage for save, wishlist, missing credentials, provider failure, and repeated navigation.

## Answer

- Added Discogs-only Library and Wishlist save actions without provider
  response persistence or automatic Edition assignment.
- Preserved source identities and user-authored values while refreshing
  transient Discogs metadata on demand.
- Integrated implementation commits `1ba7155` and `c72f82c`; focused
  collection/browser tests pass (3 tests).
