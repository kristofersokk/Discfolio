# 19: External image caching — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 and 03 can run in parallel after 01; 04 touches all three image components and waits for both.
- 03: Artist portraits are served as binary from `/api/artists/[id]/image` (hashed URL, credit in the `X-Artist-Image-Credit` header) and cached in `imageCache` under `<route>\u0000portrait` ([03](./issues/03-serve-artist-portraits-from-their-route.md)).
- 01: one shared client cache, `imageCache` in `src/lib/image-cache.ts` (`get`/`set`/`forget`/`retain`/`release`/`discard`, 64 entries); key it by source + revision ([01](./issues/01-share-one-client-image-cache.md)).

## Issue order

| Ticket                                                                                                | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Share one client image cache](./issues/01-share-one-client-image-cache.md)                       | None       | resolved        |
| [02: Cache Release covers](./issues/02-cache-release-covers.md)                                       | 01         | ready-for-agent |
| [03: Serve Artist portraits from their route](./issues/03-serve-artist-portraits-from-their-route.md) | 01         | resolved        |
| [04: Use one missing-image placeholder](./issues/04-use-one-missing-image-placeholder.md)             | 02, 03     | ready-for-agent |
