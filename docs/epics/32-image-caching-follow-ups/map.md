# 32: Image caching follow-ups — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 01 and 02 change different routes and views, so neither blocks the other.
- [01](./issues/01-store-release-covers-on-the-server.md): Exact Release covers are stored in the cached artwork table under `release:<id>` and answered from there; the route's in-memory map is gone

## Issue order

| Ticket                                                                                                    | Blocked by | Status          |
| --------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Store Release covers on the server](./issues/01-store-release-covers-on-the-server.md)               | None       | resolved        |
| [02: Retry an Artist image that failed to load](./issues/02-retry-an-artist-image-that-failed-to-load.md) | None       | ready-for-agent |
