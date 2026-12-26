# 33: Retro findings: triage hand-off and the status tool — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 01 is docs only and blocks nothing.
- 03 waits for 02 because both change the status tool's command-line parsing.
- 04 was added on 2026-12-26 from the retro of epic 28, and waits for 03 for the same reason.
- [01](./issues/01-let-triage-and-retro-write-their-tickets.md): triage and retro sessions write their agreed tickets; only grilling hands over.
- [02](./issues/02-list-issues-by-status.md): `npm run status -- --list <status>...` lists specs and tickets in epic map order; epics without a row come last.
- [03](./issues/03-add-epic-rows-and-set-blockers.md): `--add-epic` and `--blocked-by` write the epic map; a new epic without `--blocked-by` has no blockers, and no other epic's change.
- [04](./issues/04-record-a-decision-when-resolving.md): resolving with `--note "<text>"` adds the ticket's line here; the implementer steps use it.
- 06 was found in the epic's review on 2026-12-26.

## Issue order

| Ticket                                                                                                                                | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Let triage and retro write their tickets](./issues/01-let-triage-and-retro-write-their-tickets.md)                               | None       | resolved     |
| [02: List issues by status](./issues/02-list-issues-by-status.md)                                                                     | None       | resolved     |
| [03: Add epic rows and set blockers](./issues/03-add-epic-rows-and-set-blockers.md)                                                   | 02         | resolved     |
| [04: Record a decision when resolving a ticket](./issues/04-record-a-decision-when-resolving.md)                                      | 03         | resolved     |
| [05: Keep the epic map formatted when a follow-up is removed](./issues/05-keep-the-epic-map-formatted-when-a-follow-up-is-removed.md) | None       | needs-triage |
| [06: Refuse a blocker cycle](./issues/06-refuse-a-blocker-cycle.md)                                                                   | None       | needs-triage |
