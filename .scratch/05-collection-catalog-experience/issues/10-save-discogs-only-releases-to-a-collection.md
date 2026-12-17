# 10: Save Discogs-only Releases to a collection

**Type:** implementation

**What to build:** Let collectors save a Discogs Release that has no confirmed MusicBrainz match without fabricating an identity or losing access to it offline.

**Blocked by:** 09: Discover Discogs Releases safely.

**Status:** ready-for-agent

- [ ] Let collectors explicitly add a Discogs-only Release to an Album's Edition, Library, or Wishlist without assigning it a MusicBrainz identity or claiming an unconfirmed match.
- [ ] Keep Discogs identity, Album association, Edition assignment, and existing MusicBrainz Release selections distinct and usable.
- [ ] Preserve saved selections during refresh and make their catalog details and collection actions available offline.
- [ ] Preserve existing data using append-only migrations and maintain MusicBrainz and user-maintained offline workflows independently of Discogs.
- [ ] Add focused tests for saving, editing, removing, refreshing, and reopening Discogs-only selections offline, including identity and association preservation.
