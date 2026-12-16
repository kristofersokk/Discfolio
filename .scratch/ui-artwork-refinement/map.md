# UI and artwork refinement map

## Decisions-so-far

- The [spec](./spec.md) defines the scope and preserves existing collection,
  Edition, Release, and offline behavior.
- Tickets 01–03 are independent vertical slices. Ticket 04 establishes artwork
  delivery and persistent caching; ticket 05 builds on that foundation.
- Ticket status and blockers are authoritative; start with the first unblocked,
  unclaimed ticket in issue order.

## Issue order

| Ticket | Blocked by | Status |
| --- | --- | --- |
| [01: Refine Album and Edition actions and navigation](./issues/01-refine-album-edition-actions-and-navigation.md) | None | claimed |
| [02: Filter Library by owned Format](./issues/02-filter-library-by-owned-format.md) | None | claimed |
| [03: Use segmented controls for tab groups](./issues/03-use-segmented-controls-for-tab-groups.md) | None | claimed |
| [04: Serve and persist artwork through Discfolio](./issues/04-serve-and-persist-artwork-through-discfolio.md) | None | claimed |
| [05: Keep artwork refreshes fresh and artwork legible](./issues/05-keep-artwork-refreshes-fresh-and-artwork-legible.md) | 04 | ready-for-agent |
