# 10: Show saved albums on artist pages

**What to build:** Recognize a collector's saved albums on artist pages, including when the catalog is unavailable or no longer credits the artist.

**Blocked by:** 03: Manage Wishlist entries; 09: Search artists and browse discographies.

**Status:** ready-for-agent

- [ ] Artist pages mark an album when any edition is in Library or Wishlist without implying that all editions or formats are owned.
- [ ] Offline, eligible locally saved albums with matching saved album-level artist IDs remain visible and open their shared detail view; the discography is clearly marked incomplete.
- [ ] After a catalog discography completes successfully, eligible saved albums with matching artist IDs that are absent from it appear as saved-only. An incomplete or failed load never presents absence as confirmed.
- [ ] Artists with the same name remain distinct by MusicBrainz ID, including individual credits on collaborations. Browser tests cover both list indicators, offline saved albums, completed catalog absence and partial or failed loads.
