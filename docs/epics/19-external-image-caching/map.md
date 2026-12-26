# 19: External image caching — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 and 03 can run in parallel after 01; 04 touches all three image components and waits for both.
- 04: one `MissingImage` atom (`src/components/atoms/missing-image.tsx`, design A: glyph by kind, no visible text, role `img` named "Album cover missing" / "Release cover missing" / "Artist image missing") fills its parent; Release, Album and Artist images all use it ([04](./issues/04-use-one-missing-image-placeholder.md)).
- 03: Artist portraits are served as binary from `/api/artists/[id]/image` (hashed URL, credit in the `X-Artist-Image-Credit` header) and cached in `imageCache` under `<route>\u0000portrait` ([03](./issues/03-serve-artist-portraits-from-their-route.md)).
- 01: one shared client cache, `imageCache` in `src/lib/image-cache.ts` (`get`/`set`/`forget`/`retain`/`release`/`discard`, 64 entries); key it by source + revision ([01](./issues/01-share-one-client-image-cache.md)).
- 02: Release covers use `imageCache` keyed by route + the Album `artworkRevision`; the route redirects to a `?v=` content hash like Album artwork, and a stale hash redirects to the current one ([02](./issues/02-cache-release-covers.md)).

- Review fixes (8a8219c): a refresh forgets the Album's and its Releases' cached covers (`imageCache.forgetWhere`), so they stay fresh after client navigation; the cache holds 500 entries (well-known Albums have 75–100 Releases) and never evicts images on screen; screen use is counted per URL; image routes redirect a stale hash and hash the image bytes (`src/library/image-revision.ts`); the Release route keeps a redirected image for its follow-up request; a loading portrait shows a Skeleton; the picker placeholder is design A again ([04](./issues/04-use-one-missing-image-placeholder.md)). Follow-ups: [05](./issues/05-store-release-covers-on-the-server.md), [06](./issues/06-retry-a-portrait-that-failed-to-load.md).

## Issue order

| Ticket                                                                                                  | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Share one client image cache](./issues/01-share-one-client-image-cache.md)                         | None       | resolved     |
| [02: Cache Release covers](./issues/02-cache-release-covers.md)                                         | 01         | resolved     |
| [03: Serve Artist portraits from their route](./issues/03-serve-artist-portraits-from-their-route.md)   | 01         | resolved     |
| [04: Use one missing-image placeholder](./issues/04-use-one-missing-image-placeholder.md)               | 02, 03     | resolved     |
| [05: Store Release covers on the server](./issues/05-store-release-covers-on-the-server.md)             | None       | needs-triage |
| [06: Retry an Artist portrait that failed to load](./issues/06-retry-a-portrait-that-failed-to-load.md) | None       | needs-triage |
