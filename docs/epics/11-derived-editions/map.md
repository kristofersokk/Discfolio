# 11: Derived Editions — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope; [ADR 0005](../../adr/0005-editions-derived-from-tracklists.md) records the
  reasons for deriving Editions.
- Derivation with Standard and Unknown replaces manual Editions in one slice,
  so there is never a period with two ways Editions come about.
- Corrections (03) and demo data (04) both need naming (02) and can run in
  parallel.

## Issue order

| Ticket                                                                                                           | Blocked by | Status          |
| ---------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Derive Editions from tracklists, replacing manual Editions](./issues/01-derive-editions-from-tracklists.md) | None       | claimed         |
| [02: Name and order derived Editions](./issues/02-name-and-order-derived-editions.md)                            | 01         | ready-for-agent |
| [03: Correct derived Editions: move a Release, rename an Edition, undo](./issues/03-correct-derived-editions.md) | 02         | ready-for-agent |
| [04: Show derived Editions in demo mode](./issues/04-show-derived-editions-in-demo-mode.md)                      | 02         | ready-for-agent |
