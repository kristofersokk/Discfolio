# 01: Remove Discogs Releases and cross-source reconciliation from the product

**Type:** implementation

**What to build:** The album page lists only MusicBrainz Releases. There is no Discogs section, Discogs search, "load more", Discogs attribution or Discogs links anywhere, the catalog-source menu offers only its MusicBrainz link and metadata table, and Release cards no longer show ambiguous-match or reconciliation flags. The Discogs catalog client, the Discogs-only API routes (Discogs Releases, Discogs selections, Release Discogs links), the Discogs policy module, the attribution component and the cross-source reconciliation module are deleted.

**Blocked by:** None (can start immediately). Epic 07 must be resolved first.

**Status:** ready-for-agent

- [ ] Delete the Discogs client, routes, policy, attribution and reconciliation code, and every UI path that reaches them, including the MusicBrainz lookup of Discogs links.
- [ ] Remove the Discogs part of the catalog-source menu and reconciliation flags from Release cards.
- [ ] Delete the tests that only cover Discogs (client, routes, links, collection saving, reconciliation) and remove Discogs cases from the remaining tests.
- [ ] Release discovery, album page data, saving to the Library and Wishlist, and metadata refresh behave as before for MusicBrainz Releases, shown by the existing route tests with the fake MusicBrainz server.
- [ ] The Release-discovery and exact-Release browser tests pass with the Discogs section gone.
- [ ] Stored data and provenance are left for ticket 02; the app must still start against existing data.
