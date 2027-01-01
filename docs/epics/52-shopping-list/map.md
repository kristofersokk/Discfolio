# 52: Shopping list — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 builds the planner with the two plans about money. 03 and 04 add to it one after the other, because they change the same function.

## Issue order

| Ticket                                                                                            | Blocked by | Status          |
| ------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Choose how plans and the list look](./issues/01-choose-how-plans-and-the-list-look.md)       | None       | ready-for-agent |
| [02: Plan the cheapest purchase](./issues/02-plan-the-cheapest-purchase.md)                       | 01         | ready-for-agent |
| [03: Plan for few Stores and early arrival](./issues/03-plan-for-few-stores-and-early-arrival.md) | 02         | ready-for-agent |
| [04: Plan with pre-orders](./issues/04-plan-with-pre-orders.md)                                   | 03         | ready-for-agent |
| [05: Save a plan and check its prices](./issues/05-save-a-plan-and-check-its-prices.md)           | 02         | ready-for-agent |
| [06: Mark items as ordered and arrived](./issues/06-mark-items-as-ordered-and-arrived.md)         | 05         | ready-for-agent |
