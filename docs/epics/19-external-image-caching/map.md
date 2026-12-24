# 19: External image caching — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 and 03 can run in parallel after 01; 04 touches all three image components and waits for both.

## Issue order

| Ticket                                                                                                | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Share one client image cache](./issues/01-share-one-client-image-cache.md)                       | None       | ready-for-agent |
| [02: Cache Release covers](./issues/02-cache-release-covers.md)                                       | 01         | ready-for-agent |
| [03: Serve Artist portraits from their route](./issues/03-serve-artist-portraits-from-their-route.md) | 01         | ready-for-agent |
| [04: Use one missing-image placeholder](./issues/04-use-one-missing-image-placeholder.md)             | 02, 03     | ready-for-agent |
