# 01: Run the real Artist image loader in demo mode

**Type:** implementation

**What to build:** The decision for [17/04](../../17-demo-cover-art-and-demo-page/issues/04-demo-branch-in-the-artist-image-path.md). The demo's mock services answer the MusicBrainz URL relationships, Wikidata `wbgetclaims` and Commons `imageinfo` requests that `loadVerifiedArtistImage` makes. The Wikidata and Commons base URLs become configurable, as `DISCFOLIO_ARTWORK_URL` is for artwork, and the host checks in `src/catalog/artist-image.ts` accept the configured hosts. The `DISCFOLIO_DEMO_MODE` branch in `getArtistImage` (`src/library/artist-image.ts`) is removed.

**Blocked by:** None

**Status:** resolved

- [x] Nothing in `src/` branches on `DISCFOLIO_DEMO_MODE` for Artist images.
- [x] The demo's Artist pages show images loaded by `loadVerifiedArtistImage` from the mock services.

## Answer

`getArtistImage` always calls `loadVerifiedArtistImage`. `DISCFOLIO_WIKIDATA_URL` and `DISCFOLIO_COMMONS_URL` override the service roots (the loader asks `w/api.php` below them), and image files may also come from the configured Commons origin. The links to Wikidata items and Commons files stay checked against the public hosts, because they are identities that the credit shows, not addresses that are fetched.

The demo's mock services (`artistRelations` and `artistImageResponse` in `scripts/demo-artwork.mjs`) build their answers from the image JSON that the downloader stores, whose format is unchanged. The stored image does not name its Wikidata item, so the mocks use a made-up one per Artist. `scripts/browser-test-server.mjs` accepts only local addresses for the two services and defaults them to one where nothing listens, so app tests cannot reach the public ones. `src/catalog/artist-image-schema.ts` had no user left and is removed.

Seen failing first: "configured Wikidata and Commons services are asked instead of the public ones" (the public hosts were asked), "demo mode loads its downloaded Artist image through the mock services" and two tests in `tests/demo-artwork.test.ts` (the mock service functions did not exist), "browser test server refuses nonlocal Artist image services" (the address was accepted), and the demo page app test, with the mock relationship taken out (no portrait appeared).
