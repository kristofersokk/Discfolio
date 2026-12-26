# 09: Keep the epic map formatted and free of blocker cycles

**Type:** implementation

**What to build:** The fixes for [33/05](../../33-retro-findings-triage-and-status-tool/issues/05-keep-the-epic-map-formatted-when-a-follow-up-is-removed.md) and [33/06](../../33-retro-findings-triage-and-status-tool/issues/06-refuse-a-blocker-cycle.md), both in `scripts/epic-status.mjs`. `setStatus` removes a follow-up's row but keeps the column widths, so the map fails `oxfmt --check` when that row was the widest. `--blocked-by` refuses only an epic that blocks itself, so two epics can wait for each other. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] After `npm run status -- NN/MM resolved` or `wontfix`, the epic map is formatted as Oxfmt formats it, also when the removed row was the widest of its table. The existing `formatMap` does this.
- [x] `npm run status -- NN --blocked-by` refuses blockers that lead back to the epic, directly or through other epics, and changes nothing. The message shows the cycle, such as `26 → 27 → 26`.
- [x] `--add-epic` with `--blocked-by` refuses a cycle too.
- [x] Each case is tested on temporary maps.

## Answer

`setStatus` removes a follow-up's row and formats the epic map with `formatMap`, so it is now async. It prepares the new map before writing anything, and refuses to remove a row from a map with conflict markers, which formatting would garble. `--blocked-by` and `--add-epic` follow the Blocked by column of the epic map from each new blocker and refuse the shortest cycle, such as `Epic 26 would wait for itself: 26 → 27 → 26`. Resolved epics count too.

Tests seen failing first, in `tests/epic-status.test.ts`:

- "closing the ticket of the widest follow-up row leaves the epic map formatted": the table kept the width of the removed row.
- "blockers that lead back to the epic are refused with the cycle, and nothing is written": missing expected rejection.
- "a follow-up is not removed from a map with conflict markers, and nothing is written": missing expected rejection, seen with the refusal taken out.
