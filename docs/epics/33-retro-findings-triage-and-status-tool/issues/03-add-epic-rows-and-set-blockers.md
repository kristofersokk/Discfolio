# 03: Add epic rows and set blockers

**Type:** implementation

**What to build:** `npm run status -- --add-epic NN --after MM [--blocked-by AA,BB]` adds a new epic's row to the epic map right after epic MM, with its title from the spec, the given blockers and the spec's status. `npm run status -- NN --blocked-by AA,BB` (or `none`) sets an existing epic's blockers. Neither changes any other epic's blockers: an epic is not always blocked by the one above it, so the agent sets each blocker itself. The issue tracker workflow and Workflow's "add a row when an epic is created" point to the commands. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A row is added after the named epic with title, blockers and status, and the table stays Oxfmt-formatted.
- [ ] Setting blockers changes only the named epic's row.
- [ ] Refused: an epic with no spec, an unknown `--after` epic, a blocker with no epic, and a row that already exists.
- [ ] Tested through the status module's exported functions with fixture epic folders.
