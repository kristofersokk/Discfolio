# 02: List issues by status

**Type:** implementation

**What to build:** `npm run status -- --list <status> [<status>...]` prints every spec and ticket with one of the given statuses, one line each with its number, status, title and path, in epic-map order with each spec before its tickets. It reads both the `Status:` and `**Status:**` forms. The issue tracker's Wayfinding section points to it for triage. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Specs and tickets in both status forms are listed; nothing else is.
- [ ] Order follows the epic map, each spec before its tickets, tickets by number.
- [ ] An unknown status is refused with the list of valid ones; no match prints nothing and exits 0.
- [ ] Tested through the status module's exported functions with fixture epic folders.
- [ ] The Wayfinding section names the command.
