# 02: Sync map statuses from their files

**Type:** implementation

**What to build:** A map conflict is resolved by keeping both sides' rows and running `npm run status -- --sync`. The sync sets every status cell in the epic map and each epic's map from the linked spec's or ticket's `Status:` line, rebuilds the Open follow-ups table from the open tickets in resolved epics, prints each change, and keeps and names any row it cannot match to a file. `status:check`'s mismatch message names the sync. The [coordinator conventions](../../../conventions/coordinator.md) say how to resolve a map conflict. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `npm run status -- --sync` fixes stale status cells in both kinds of map and prints each change.
- [ ] The sync adds missing Open follow-ups rows and removes rows of follow-ups no longer open.
- [ ] A row that links no file is kept and named.
- [ ] `status:check`'s mismatch failure names `npm run status -- --sync`.
- [ ] The coordinator conventions say: on a map conflict, keep both sides' rows once each, then sync.
- [ ] Tested through the exported sync function with a fixture epic tree.
