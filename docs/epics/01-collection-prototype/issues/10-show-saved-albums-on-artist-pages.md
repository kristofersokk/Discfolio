# 10: Show saved albums on artist pages

**What to build:** Recognize a collector's saved albums on artist pages, including when the catalog is unavailable or no longer credits the artist.

**Type:** feature

**Blocked by:** 03: Manage Wishlist entries; 09: Search artists and browse discographies.

**Status:** resolved

- [x] Artist pages mark an album when any edition is in Library or Wishlist without implying that all editions or formats are owned.
- [x] Offline, eligible locally saved albums with matching saved album-level artist IDs remain visible and open their shared detail view; the discography is clearly marked incomplete.
- [x] After a catalog discography completes successfully, eligible saved albums with matching artist IDs that are absent from it appear as saved-only. An incomplete or failed load never presents absence as confirmed.
- [x] Artists with the same name remain distinct by MusicBrainz ID, including individual credits on collaborations. Browser tests cover both list indicators, offline saved albums, completed catalog absence and partial or failed loads.

## Answer

- Merged saved albums by album and artist IDs, independently loaded Library
  and Wishlist membership, and distinguished incomplete discovery from
  confirmed catalog absence. Saved artwork remains available offline.
- Passed lint, formatting, typecheck, and the full suite using isolated test
  directories. Browser coverage
  includes named editions, changed credits, failures, retries, offline detail,
  cached artwork, responsive widths, keyboard focus, and 200% zoom. Measured
  indicator text and focus contrast exceed WCAG thresholds. Production build
  and standalone validation passed; manual screen-reader checking remains
  outstanding.
- Independent medium-depth Standards and Spec reviews identified artwork,
  cache size, exclusion ordering, independent list failures, and stale
  membership; fixed these. Historical eligibility evidence is tracked in
  [issue 18](./18-preserve-saved-album-eligibility-evidence.md).
- Fixed a return-scroll race when saved-list status updates shift the artist
  page, while preserving user-initiated scrolling during loading.
