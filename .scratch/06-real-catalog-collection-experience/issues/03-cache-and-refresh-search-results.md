# 03: Cache and refresh search results

**Type:** implementation

**What to build:** Make repeated Artist and Album searches prompt and reliable across restarts. Cached pages remain usable while refreshes run, and stale, incomplete, failed, offline, and expired states are communicated honestly.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Persist independent Artist and Album result pages across restarts.
- [ ] Reuse completed results for 24 hours, then show stale results immediately while refreshing in the background.
- [ ] Add manual refresh, honest cached/offline/failed/incomplete states, 30-day expiration, and clearing without affecting collection data.
- [ ] Never record a failed or incomplete page as a completed search.
- [ ] Keep independent pagination and recovery usable when one provider page fails.
- [ ] Add integration and browser coverage for restart reuse, stale boundaries, refresh, expiry, clearing, failures, and offline browsing.

