# 32: Image caching follow-ups — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 01 and 02 change different routes and views, so neither blocks the other.
- [01](./issues/01-store-release-covers-on-the-server.md): Exact Release covers are stored in the cached artwork table under `release:<id>` and answered from there; the route's in-memory map is gone
- [02](./issues/02-retry-an-artist-image-that-failed-to-load.md): A failed Artist image shows an error with Retry; the route now answers 503 when a source cannot be reached, where it used to answer 404

## Issue order

| Ticket                                                                                                      | Blocked by | Status       |
| ----------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Store Release covers on the server](./issues/01-store-release-covers-on-the-server.md)                 | None       | resolved     |
| [02: Retry an Artist image that failed to load](./issues/02-retry-an-artist-image-that-failed-to-load.md)   | None       | resolved     |
| [03: Check image bytes before storing them](./issues/03-check-image-bytes-before-storing.md)                | None       | needs-triage |
| [04: Keep focus when Retry removes its own button](./issues/04-keep-focus-when-retry-removes-its-button.md) | None       | needs-triage |
| [05: Finish a failed image request](./issues/05-finish-a-failed-image-request.md)                           | None       | needs-triage |
