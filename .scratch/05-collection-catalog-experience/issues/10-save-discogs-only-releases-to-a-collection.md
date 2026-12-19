# 10: Save Discogs-only Releases to a collection

**Type:** implementation

**What to build:** Let collectors save a Discogs Release that has no confirmed MusicBrainz match without fabricating an identity or losing their selection offline.

**Blocked by:** 09: Discover Discogs Releases safely.

**Status:** resolved

**Superseding scope:** Epic 06 ticket 07 owns this work. Preserve collection
selections independently of provider availability; retention and offline
display of Discogs API metadata are subject to verified provider conditions.

- [ ] Let collectors explicitly add a Discogs-only Release to an Album's Edition, Library, or Wishlist without assigning it a MusicBrainz identity or claiming an unconfirmed match.
- [ ] Keep Discogs identity, Album association, Edition assignment, and existing MusicBrainz Release selections distinct and usable.
- [ ] Preserve saved selections during refresh and make collection actions available offline without assuming indefinite retention of Discogs metadata.
- [ ] Preserve existing data using append-only migrations and maintain MusicBrainz and user-maintained offline workflows independently of Discogs.
- [ ] Add focused tests for saving, editing, removing, refreshing, and reopening Discogs-only selections offline, including identity and association preservation and permission-sensitive metadata retention.

## Answer

Resolved by supersession, not by implementing Discogs-only collection
persistence in Epic 05. Epic 06 ticket 07 owns this scope and depends on
Release discovery in [Epic 06 ticket 06](../../06-real-catalog-collection-experience/issues/06-discover-discogs-releases-safely.md).
The newer scope retains only source IDs and does not promise offline Discogs
metadata while provider terms remain unresolved.
