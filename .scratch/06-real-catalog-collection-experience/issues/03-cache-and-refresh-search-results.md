# 03: Cache and refresh search results

**Type:** implementation

**What to build:** Make repeated Artist and Album searches prompt and reliable across restarts. Cached pages remain usable while refreshes run, and stale, incomplete, failed, offline, and expired states are communicated honestly.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Persist independent Artist and Album result pages across restarts.
- [x] Reuse completed results for 24 hours, then show stale results immediately while refreshing in the background.
- [x] Add manual refresh, honest cached/offline/failed/incomplete states, 30-day expiration, and clearing without affecting collection data.
- [x] Never record a failed or incomplete page as a completed search.
- [x] Keep independent pagination and recovery usable when one provider page fails.
- [x] Add integration and browser coverage for restart reuse, stale boundaries, refresh, expiry, clearing, failures, and offline browsing.

## Answer

Implemented on `ticket/06-03` in commits `844120a` and `3ed993f`. Added
persistent independent search-page caching, stale-while-refresh behavior,
manual refresh (including empty cached results), failure recovery, cache
expiration, and a cache-only clear action. The cache and UI behavior are
covered by integration and browser tests.
