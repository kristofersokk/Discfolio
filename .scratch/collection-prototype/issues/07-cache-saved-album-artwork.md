# 07: Cache artwork for saved albums

**What to build:** Keep available artwork for saved albums usable offline without persistently caching artwork for unsaved search results.

**Blocked by:** 06: Classify catalog releases into editions.

**Status:** resolved

- [x] Saved album and edition views use edition-specific artwork when available and album artwork as a fallback; a representative or missing image never prevents saving.
- [x] Successfully fetched artwork for saved albums is stored locally and remains visible offline and after restart. Unsaved search-result artwork is not stored in the application's persistent artwork cache.
- [x] Cached artwork remains while any edition of the album is saved, and the final-entry warning explains that confirming removal also deletes cached artwork. Cancellation retains it; confirmation removes it.
- [x] Browser tests with controllable artwork responses cover fallback, unavailable images, cache boundaries, offline use and final-entry cleanup.

## Answer

- Added persistent artwork caching for saved albums, with edition artwork and
  album fallback, offline access, and cleanup when the final entry is removed.
- Verified browser and database tests, production build, standalone persistence,
  lint, formatting, and typechecking. Reviewed the ticket against the spec and
  repository conventions.
- Recorded a separate standalone packaging concern in [issue 14](./14-prevent-database-in-standalone-output.md).
