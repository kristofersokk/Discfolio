# 34: Retro findings: one check per ticket and conventions by agent — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 waits for 01, so that the check rules are settled before they move. 04 waits for 01 because both change the check runner. 03 and 05 can run at any time.
- 06 was added on 2026-12-26 from the triage of 30/07. It waits for 02, which moves the rule it changes.

## Issue order

| Ticket                                                                                              | Blocked by | Status          |
| --------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Run the full check on every ticket](./issues/01-run-the-full-check-on-every-ticket.md)         | None       | claimed         |
| [02: Split the conventions by agent](./issues/02-split-the-conventions-by-agent.md)                 | 01         | ready-for-agent |
| [03: Refuse unexplained timed waits in app tests](./issues/03-refuse-unexplained-timed-waits.md)    | None       | ready-for-agent |
| [04: Print short extracts of failing checks](./issues/04-print-short-extracts-of-failing-checks.md) | 01         | ready-for-agent |
| [05: Say how to write a safe delete](./issues/05-say-how-to-write-a-safe-delete.md)                 | None       | ready-for-agent |
| [06: Run the quick check on merge commits](./issues/06-run-the-quick-check-on-merge-commits.md)     | 02         | ready-for-agent |
