# 01: Run the real Artist image loader in demo mode

**Type:** implementation

**What to build:** The decision for [17/04](../../17-demo-cover-art-and-demo-page/issues/04-demo-branch-in-the-artist-image-path.md). The demo's mock services answer the MusicBrainz URL relationships, Wikidata `wbgetclaims` and Commons `imageinfo` requests that `loadVerifiedArtistImage` makes. The Wikidata and Commons base URLs become configurable, as `DISCFOLIO_ARTWORK_URL` is for artwork, and the host checks in `src/catalog/artist-image.ts` accept the configured hosts. The `DISCFOLIO_DEMO_MODE` branch in `getArtistImage` (`src/library/artist-image.ts`) is removed.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Nothing in `src/` branches on `DISCFOLIO_DEMO_MODE` for Artist images.
- [ ] The demo's Artist pages show images loaded by `loadVerifiedArtistImage` from the mock services.
