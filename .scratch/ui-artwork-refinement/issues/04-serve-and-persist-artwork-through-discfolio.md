# 04: Serve and persist artwork through Discfolio

**Type:** implementation

**What to build:** Keep artwork available throughout Discfolio through a safe, persistent delivery path, including when the catalog service is unavailable.

**Blocked by:** None (can start immediately).

**Status:** claimed

- [ ] Display externally sourced artwork through Discfolio across Search, Library, Wishlist, Album, Edition, and Release views, without exposing an arbitrary-URL proxy.
- [ ] Validate artwork identifiers before use and again at the server boundary, report invalid inputs clearly, and retain upstream image safety limits; cache successfully retrieved artwork persistently and on demand without proactively downloading catalog images.
- [ ] Keep cached artwork across restarts and removal of the final Library or Wishlist entry; caching artwork for an unsaved Album must not save that Album to either collection.
- [ ] Preserve existing cached artwork during schema upgrades and support existing databases and documented persistent deployments with append-only migrations.
- [ ] Serve cached images while the upstream service is unavailable, preserve Release-to-Album fallback, distinguish confirmed missing images from service or storage failures, and provide retry for failures.
