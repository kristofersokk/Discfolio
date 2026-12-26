# 01: Store Release covers on the server

**Type:** implementation

**What to build:** A Release cover seen once appears at once after a reload, also while Cover Art Archive is slow or down. The exact Release artwork lookup reads the cover stored under `release:<id>` in the cached artwork table first, and stores a downloaded cover before returning it; the Release artwork route then answers from storage, with or without a `?v=` hash, and its in-memory map of redirected covers goes. See the [spec](../spec.md). The fix for [19/05](../../19-external-image-caching/issues/05-store-release-covers-on-the-server.md).

**Blocked by:** None

**Status:** resolved

- [x] A Release cover fetched once is answered from storage, with and without a hash, without another request to Cover Art Archive, also while it is down.
- [x] A stale hash still redirects to the current one.
- [x] A missing cover is still a 404 and a failed download still a 503; neither is stored.
- [x] The Album metadata refresh still refreshes stored Release covers of saved Albums.
- [x] The in-memory redirected-cover map is removed from the route.

## Answer

The exact Release artwork lookup reads the cover stored under `release:<id>`
first and stores a downloaded one before returning it. The route's in-memory
map is gone. If storing fails, the route answers 503, as for a failed download.
The user guide and roadmap now say that Release covers are stored.

Seen failing first, in `tests/release-artwork.test.ts`: "a Release cover fetched
once is answered from storage, also while Cover Art Archive is down" (503
instead of 307) and "a Release cover first requested with its hash is stored"
(503 instead of 200). In `tests/artwork.test.ts`, the added steps on refreshing
a saved Album failed because the Release route served the new cover from the
source instead of the stored one before the refresh.

Added after the review: the metadata refresh also refreshes the stored covers of
Releases of the Unknown edition, and a slow first download no longer overwrites
a cover that a refresh stored meanwhile, for Album covers too.
