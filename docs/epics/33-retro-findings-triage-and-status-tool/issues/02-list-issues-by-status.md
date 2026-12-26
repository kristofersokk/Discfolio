# 02: List issues by status

**Type:** implementation

**What to build:** `npm run status -- --list <status> [<status>...]` prints every spec and ticket with one of the given statuses, one line each with its number, status, title and path, in epic-map order with each spec before its tickets. It reads both the `Status:` and `**Status:**` forms. The issue tracker's Wayfinding section points to it for triage. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Specs and tickets in both status forms are listed; nothing else is.
- [x] Order follows the epic map, each spec before its tickets, tickets by number.
- [x] An unknown status is refused with the list of valid ones; no match prints nothing and exits 0.
- [x] Tested through the status module's exported functions with fixture epic folders.
- [x] The Wayfinding section names the command.

## Answer

`npm run status -- --list <status>...` prints one line per spec and ticket,
such as `33/02  claimed  List issues by status  docs/epics/...`, through the
new `listByStatus` in `scripts/epic-status.mjs`. Epics without a row in the
epic map come last. Naming no status is refused like an unknown one, with the
valid statuses. The issue tracker names the command under Wayfinding and
Triaging follow-ups.

Tests in `tests/epic-status.test.ts`, each seen failing first:

- "the list has specs and tickets of both status forms in epic map order":
  `TypeError: listByStatus is not a function`.
- "listing an unknown status, or none, is refused with the valid ones":
  `Missing expected exception`.
- "the list command prints one line per item, and nothing without a match": the
  command printed the usage text and failed.
