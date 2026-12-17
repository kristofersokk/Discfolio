# 05: Discover Releases on Album visits

**Type:** implementation

**Status:** resolved

**What to build:** Begin catalog Release discovery when an Album view opens,
without changing Library or Wishlist membership. Display cached and incremental
results immediately and retain an Edition-first manual path when catalog data
is unavailable or incomplete.

**Blocked by:** 01: Establish the Edition-first collection model

- [x] Visiting an Album starts Release discovery without creating collection
      membership.
- [x] Cached Releases are visible immediately.
- [x] Incremental results become usable as discovery continues.
- [x] Loading, incomplete, failed, and retryable states are visible.
- [x] A failed discovery preserves already displayed results.
- [x] Unsaved Albums and offline users can still record an unspecified-release
      Edition where the existing catalog boundary permits.
- [x] Offline users see a retryable discovery error when no cache exists.

## Answer

Album visits now start Release discovery without changing collection membership.
Cached and incremental results remain usable, with visible incomplete/error
states and retry behavior for unavailable catalog data.
