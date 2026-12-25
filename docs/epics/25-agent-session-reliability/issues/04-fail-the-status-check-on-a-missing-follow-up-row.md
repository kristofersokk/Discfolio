# 04: Fail the status check on a missing follow-up row

**Type:** implementation

**What to build:** `status:check` (`scripts/epic-status.mjs`) only compares follow-up rows that exist. It also fails when an open ticket (needs-triage or another non-resolved status) in a resolved epic has no row under Open follow-ups in `docs/epics/map.md`, naming the ticket. In epic 16, 16/13 was missing its row and the check passed.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The check fails on a fixture with a missing row and passes on the repo; tested as a module.
