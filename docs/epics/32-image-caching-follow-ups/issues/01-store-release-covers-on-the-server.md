# 01: Store Release covers on the server

**Type:** implementation

**What to build:** A Release cover seen once appears at once after a reload, also while Cover Art Archive is slow or down. The exact Release artwork lookup reads the cover stored under `release:<id>` in the cached artwork table first, and stores a downloaded cover before returning it; the Release artwork route then answers from storage, with or without a `?v=` hash, and its in-memory map of redirected covers goes. See the [spec](../spec.md). The fix for [19/05](../../19-external-image-caching/issues/05-store-release-covers-on-the-server.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A Release cover fetched once is answered from storage, with and without a hash, without another request to Cover Art Archive, also while it is down.
- [ ] A stale hash still redirects to the current one.
- [ ] A missing cover is still a 404 and a failed download still a 503; neither is stored.
- [ ] The Album metadata refresh still refreshes stored Release covers of saved Albums.
- [ ] The in-memory redirected-cover map is removed from the route.
