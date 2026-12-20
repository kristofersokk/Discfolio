# 06: Make Release cache freshness predictable

**Type:** implementation

**Status:** resolved

**What to build:** Separate completed 30-day Release discovery freshness from
failed or incomplete discovery, and keep Refresh behavior predictable. Release
refresh must retain existing results and saved ownership while broader metadata
refresh remains a separate operation.

**Blocked by:** 05: Discover Releases on Album visits

- [x] Completed discovery is cached as fresh for 30 days.
- [x] Incomplete or failed discovery is not cached as fresh and remains retryable.
- [x] A visible Release refresh icon forces Release discovery.
- [x] Broader Album metadata refresh is available separately.
- [x] Incremental retries preserve already loaded and saved results.
- [x] Catalog omissions and source refreshes cannot delete saved Copies, wishes,
      or user-corrected Release associations.
- [x] Saved Releases retain current catalog details and corrections after
      refresh.

## Answer

Completed Release discovery is cached for 30 days, while incomplete and failed
attempts remain retryable. Release-only refresh stays separate from broader
metadata refresh and retains saved collection data and corrections.
