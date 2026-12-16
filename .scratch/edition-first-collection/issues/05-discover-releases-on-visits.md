# 05: Discover Releases on Album visits

**Type:** implementation

**Status:** claimed

**What to build:** Begin catalog Release discovery when an Album view opens,
without changing Library or Wishlist membership. Display cached and incremental
results immediately and retain an Edition-first manual path when catalog data
is unavailable or incomplete.

**Blocked by:** 01: Establish the Edition-first collection model

- [ ] Visiting an Album starts Release discovery without creating collection
      membership.
- [ ] Cached Releases are visible immediately.
- [ ] Incremental results become usable as discovery continues.
- [ ] Loading, incomplete, failed, and retryable states are visible.
- [ ] A failed discovery preserves already displayed results.
- [ ] Unsaved Albums and offline users can still record an unspecified-release
      Edition where the existing catalog boundary permits.
- [ ] Offline users see a retryable discovery error when no cache exists.
