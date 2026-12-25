# 04: Fail the status check on a missing follow-up row

**Type:** implementation

**What to build:** `status:check` (`scripts/epic-status.mjs`) only compares follow-up rows that exist. It also fails when an open ticket (needs-triage or another non-resolved status) in a resolved epic has no row under Open follow-ups in `docs/epics/map.md`, naming the ticket. In epic 16, 16/13 was missing its row and the check passed.

**Blocked by:** None

**Status:** resolved

- [x] The check fails on a fixture with a missing row and passes on the repo; tested as a module.

## Answer

`findMismatches` in `scripts/epic-status.mjs` (so `npm run status:check`) also reports a ticket whose status is not `resolved` or `wontfix`, in an epic whose spec says `resolved`, when `docs/epics/map.md` has no row for it under Open follow-ups; the message names the ticket, its status and the epic. Tests in `tests/epic-status.test.ts` cover a missing row (fails), a present row (passes) and an unresolved epic (no row needed). The repo passes: epic 25 is claimed, so its needs-triage ticket 25/07 needs no row yet. One existing test now resolves ticket 01 before resolving the epic.
