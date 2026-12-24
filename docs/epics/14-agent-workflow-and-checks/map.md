# 14: Agent workflow and checks — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets touch separate files and can run in any order; 01 is docs only.
- 01: one code review per epic; the testing, background-check, review-fix
  design round and demo-injection rules are in the conventions
  ([answer](./issues/01-conventions-for-reviews-testing-checks-and-prototypes.md#answer)).
- 02: `npm run status` writes a status to every file that records it and
  `npm run status:check`, part of `npm run check`, finds mismatches
  ([answer](./issues/02-status-consistency-check-and-status-command.md#answer)).
- 03: `npm run demo` records `.scratch/demo.json` and `npm run demo -- --stop`
  stops it; `npm run shot` takes cropped, outlined screenshots
  ([answer](./issues/03-demo-record-and-screenshot-command.md#answer)).
- 04: the collection icons expose `data-slot="collection-icon"` and
  `data-filled`; browser tests use them
  ([answer](./issues/04-stable-test-hooks-for-the-collection-icons.md#answer)).

## Issue order

| Ticket                                                                                                                              | Blocked by | Status       |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Conventions for reviews, testing, checks and prototypes](./issues/01-conventions-for-reviews-testing-checks-and-prototypes.md) | None       | resolved     |
| [02: Status consistency check and status command](./issues/02-status-consistency-check-and-status-command.md)                       | None       | resolved     |
| [03: Demo record and screenshot command](./issues/03-demo-record-and-screenshot-command.md)                                         | None       | resolved     |
| [04: Stable test hooks for the collection icons](./issues/04-stable-test-hooks-for-the-collection-icons.md)                         | None       | resolved     |
| [05: Hide console windows for the remaining spawns](./issues/05-hide-console-windows-for-the-remaining-spawns.md)                   | None       | resolved     |
| [06: Select detail chip icons by role, name or data-slot](./issues/06-select-detail-chip-icons-by-role-or-data-slot.md)             | None       | needs-triage |
