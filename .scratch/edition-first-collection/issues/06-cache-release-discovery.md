# 06: Make Release cache freshness predictable

**Type:** implementation

**Status:** ready-for-agent

**What to build:** Separate completed 30-day Release discovery freshness from
failed or incomplete discovery, and keep Refresh behavior predictable. Release
refresh must retain existing results and saved ownership while broader metadata
refresh remains a separate operation.

**Blocked by:** 05: Discover Releases on Album visits

- [ ] Completed discovery is cached as fresh for 30 days.
- [ ] Incomplete or failed discovery is not cached as fresh and remains retryable.
- [ ] A visible Release refresh icon forces Release discovery.
- [ ] Broader Album metadata refresh is available separately.
- [ ] Incremental retries preserve already loaded and saved results.
- [ ] Catalog omissions and source refreshes cannot delete saved Copies, wishes,
  or user-corrected Release associations.
- [ ] Saved Releases retain current catalog details and corrections after
  refresh.
