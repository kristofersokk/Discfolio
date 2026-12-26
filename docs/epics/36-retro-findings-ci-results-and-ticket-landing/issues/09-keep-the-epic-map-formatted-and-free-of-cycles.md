# 09: Keep the epic map formatted and free of blocker cycles

**Type:** implementation

**What to build:** The fixes for [33/05](../../33-retro-findings-triage-and-status-tool/issues/05-keep-the-epic-map-formatted-when-a-follow-up-is-removed.md) and [33/06](../../33-retro-findings-triage-and-status-tool/issues/06-refuse-a-blocker-cycle.md), both in `scripts/epic-status.mjs`. `setStatus` removes a follow-up's row but keeps the column widths, so the map fails `oxfmt --check` when that row was the widest. `--blocked-by` refuses only an epic that blocks itself, so two epics can wait for each other. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] After `npm run status -- NN/MM resolved` or `wontfix`, the epic map is formatted as Oxfmt formats it, also when the removed row was the widest of its table. The existing `formatMap` does this.
- [ ] `npm run status -- NN --blocked-by` refuses blockers that lead back to the epic, directly or through other epics, and changes nothing. The message shows the cycle, such as `26 → 27 → 26`.
- [ ] `--add-epic` with `--blocked-by` refuses a cycle too.
- [ ] Each case is tested on temporary maps.
