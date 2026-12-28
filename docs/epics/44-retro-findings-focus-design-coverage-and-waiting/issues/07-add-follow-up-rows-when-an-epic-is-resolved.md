# 07: Add follow-up rows when an epic is resolved

**Type:** implementation

**What to build:** `npm run status -- NN resolved` adds the open tickets of the epic to the Open follow-ups table of the epic map, with the code that `--sync` uses (`scripts/epic-status.mjs`). See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] After `npm run status -- NN resolved` on an epic with open tickets, `npm run status:check` passes without `--sync`.
- [ ] Setting a ticket of a resolved epic to an open status adds its row too, if it has none.
- [ ] An epic without open tickets changes no follow-up row, and a row is never added twice.
- [ ] The command refuses a map with conflict markers before it writes anything.
- [ ] The [issue tracker](../../../agents/issue-tracker.md#wayfinding) says that the command does this.
