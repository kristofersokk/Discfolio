# 03: Add epic rows and set blockers

**Type:** implementation

**What to build:** `npm run status -- --add-epic NN --after MM [--blocked-by AA,BB]` adds a new epic's row to the epic map right after epic MM, with its title from the spec, the given blockers and the spec's status. `npm run status -- NN --blocked-by AA,BB` (or `none`) sets an existing epic's blockers. Neither changes any other epic's blockers: an epic is not always blocked by the one above it, so the agent sets each blocker itself. The issue tracker workflow's "add a row when an epic is created" points to the commands. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** resolved

- [x] A row is added after the named epic with title, blockers and status, and the table stays Oxfmt-formatted.
- [x] Setting blockers changes only the named epic's row.
- [x] Refused: an epic with no spec, an unknown `--after` epic, a blocker with no epic, and a row that already exists.
- [x] Tested through the status module's exported functions with fixture epic folders.

## Answer

`npm run status -- --add-epic NN --after MM [--blocked-by AA,BB]` and
`npm run status -- NN --blocked-by AA,BB` (or `none`) write the epic map
through the new `addEpic` and `setBlockers` in `scripts/epic-status.mjs`, and
leave it as Oxfmt formats it. Without `--blocked-by`, a new epic gets no
blockers. Blockers are written in the order given, once each.

Beyond the ticket, they also refuse an epic that blocks itself, a spec without
a valid status, an `--after` epic without a row, a map with conflict markers
and a table without a "Blocked by" column. The issue tracker's Conventions name
both commands.

Tests in `tests/epic-status.test.ts`, each seen failing first:

- "a new epic gets a row right after the named one, in a formatted table":
  `TypeError: addEpic is not a function`.
- "adding an epic is refused, and nothing is written, for each wrong input": a
  `TypeError` about `specPath` instead of `No epic 09`.
- "an epic is not added to a map with conflict markers or without the needed
  columns": `Missing expected rejection`.
- "setting an epic's blockers changes only its row" and "setting blockers is
  refused, and nothing is written, for each wrong input":
  `TypeError: setBlockers is not a function`.
- "the commands add an epic and set its blockers": the command printed the
  usage text and failed.
