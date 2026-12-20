# 03: Edition-first collection

This effort breaks the edition-first collection specification into vertical
implementation tickets. Statuses follow the local issue tracker workflow.

## Decisions-so-far

- Local Markdown is the configured issue tracker.
- All tickets use `ready-for-agent` until claimed or resolved.
- The one-time database reset is a deliberate prototype operation, never
  startup or refresh behavior.
- Catalog cache and collection membership remain separate concerns.
- Ticket 01 adds the normalized Edition, Copy, and Wishlist-selection model,
  removes personal released-Format evidence, and documents the explicit reset.
  See the [ticket 01 answer](./issues/01-establish-collection-model.md#answer).
- Ticket 02 records explicit Edition-first Library and Wishlist selections.
  See the [ticket 02 answer](./issues/02-record-edition-selections.md#answer).
- Ticket 03 enables optional exact Release selection without implicit
  unspecified entries. See the
  [ticket 03 answer](./issues/03-select-exact-releases.md#answer).
- Ticket 04 preserves independent Copies and Wishlist desires. See the
  [ticket 04 answer](./issues/04-preserve-copies-and-wishes.md#answer).
- Ticket 05 discovers Releases on Album visits without changing membership.
  See the [ticket 05 answer](./issues/05-discover-releases-on-visits.md#answer).
- Ticket 06 gives completed Release discovery predictable 30-day freshness.
  See the [ticket 06 answer](./issues/06-cache-release-discovery.md#answer).
- Ticket 07 presents Editions and Releases Edition-first with stable grouping.
  See the
  [ticket 07 answer](./issues/07-present-editions-and-releases.md#answer).
- Ticket 08 adds scoped Album and Edition collection actions. See the
  [ticket 08 answer](./issues/08-add-scoped-collection-actions.md#answer).
- Ticket 09 preserves distinct-Album sidebar counts across navigation and
  successful collection changes without collapsing loading, error, and zero.
  See the [ticket 09 answer](./issues/09-stabilize-sidebar-counts.md#answer).
- Ticket 10 adds supported artwork and page-content transitions. See the
  [ticket 10 answer](./issues/10-add-artwork-transitions.md#answer).
- Ticket 11 closes Edition action disclosures with Escape and returns focus to
  their triggers. See the
  [ticket 11 answer](./issues/11-complete-responsive-accessibility.md#answer).
- Ticket 12 hardens browser, persistence, migration, and deployment checks.
  See the [ticket 12 answer](./issues/12-harden-end-to-end.md#answer).
- Ticket 13 formats the affected issue docs and restores the repository-wide
  formatting check. See the
  [ticket 13 answer](./issues/13-fix-issue-formatting.md#answer).

## Tickets

| Ticket                                                 | Title                                             | Type           | Blocked by             | Status   |
| ------------------------------------------------------ | ------------------------------------------------- | -------------- | ---------------------- | -------- |
| [01](./issues/01-establish-collection-model.md)        | Establish the Edition-first collection model      | implementation | None                   | resolved |
| [02](./issues/02-record-edition-selections.md)         | Record Edition selections in Library and Wishlist | implementation | 01                     | resolved |
| [03](./issues/03-select-exact-releases.md)             | Optionally select exact Releases                  | implementation | 02                     | resolved |
| [04](./issues/04-preserve-copies-and-wishes.md)        | Preserve independent Copies and Wishlist desires  | implementation | 02, 03                 | resolved |
| [05](./issues/05-discover-releases-on-visits.md)       | Discover Releases on Album visits                 | implementation | 01                     | resolved |
| [06](./issues/06-cache-release-discovery.md)           | Make Release cache freshness predictable          | implementation | 05                     | resolved |
| [07](./issues/07-present-editions-and-releases.md)     | Present Editions and Releases Edition-first       | implementation | 02, 05                 | resolved |
| [08](./issues/08-add-scoped-collection-actions.md)     | Add scoped Album and Edition actions              | implementation | 03, 04                 | resolved |
| [09](./issues/09-stabilize-sidebar-counts.md)          | Keep sidebar counts stable                        | implementation | 02, 08                 | resolved |
| [10](./issues/10-add-artwork-transitions.md)           | Add artwork and page transitions                  | implementation | 07                     | resolved |
| [11](./issues/11-complete-responsive-accessibility.md) | Complete accessibility and responsive behavior    | implementation | 07, 08, 09, 10         | resolved |
| [12](./issues/12-harden-end-to-end.md)                 | Harden and verify end-to-end behavior             | implementation | 05, 06, 07, 08, 09, 10 | resolved |
| [13](./issues/13-fix-issue-formatting.md)              | Fix Edition-first issue formatting                | maintenance    | None                   | resolved |
