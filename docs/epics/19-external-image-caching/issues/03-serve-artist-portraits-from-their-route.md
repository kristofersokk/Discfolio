# 03: Serve Artist portraits from their route

**Type:** implementation

**What to build:** Artist portraits load from their image route with a content-hashed URL cached for a week and the shared cache, instead of being embedded in the page data.

**Blocked by:** 01

**Status:** resolved

- [x] Artist pages and search results show portraits from the route.
- [x] Page data no longer contains portrait images.
- [x] Route tests cover caching headers.

## Answer

`/api/artists/[id]/image` now serves the portrait binary like the Album artwork route: without `v` it 307-redirects (no-store) to `?v=<sha256 of the image>`; the hashed URL is `public, max-age=604800, immutable`; a stale hash, a missing portrait (404) and a failed lookup (503) are `no-store`. The credit and licence caption travels in the `X-Artist-Image-Credit` response header (URI-encoded JSON), so it is cached with the image. `ArtistImage` fetches the route, keeps the blob in the shared `imageCache` (own key: route + `portrait`) and `ArtistPortrait` renders a plain `src` plus the caption. The portrait was fetched as a base64 JSON body on the Artist page (search results show no portraits), so no page data carries it any more. Route tests in `tests/artist-image-route.test.ts`; the placeholder wording is left to 04.
