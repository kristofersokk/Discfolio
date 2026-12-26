# 02: Sync map statuses from their files

**Type:** implementation

**What to build:** A map conflict is resolved by keeping both sides' rows and running `npm run status -- --sync`. The sync sets every status cell in the epic map and each epic's map from the linked spec's or ticket's `Status:` line, rebuilds the Open follow-ups table from the open tickets in resolved epics, prints each change, and keeps and names any row it cannot match to a file. `status:check`'s mismatch message names the sync. The [coordinator conventions](../../../conventions/coordinator.md) say how to resolve a map conflict. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] `npm run status -- --sync` fixes stale status cells in both kinds of map and prints each change.
- [x] The sync adds missing Open follow-ups rows and removes rows of follow-ups no longer open.
- [x] A row that links no file is kept and named.
- [x] `status:check`'s mismatch failure names `npm run status -- --sync`.
- [x] The coordinator conventions say: on a map conflict, keep both sides' rows once each, then sync.
- [x] Tested through the exported sync function with a fixture epic tree.

## Answer

`npm run status -- --sync` calls `syncMaps` in [epic-status.mjs](../../../../scripts/epic-status.mjs) ([tests](../../../../tests/epic-status.test.ts)).

- Changed maps are formatted with Oxfmt itself, so a second run changes nothing. A map with only its layout off is printed as `formatted`.
- An issue is open unless it is `resolved` or `wontfix`, so `claimed` counts as open. The sync, `status:check` and `npm run status -- NN/MM <status>` share this rule. Follow-up rows of epics that are not resolved are removed, and each removal is printed with its row.
- Existing follow-up rows keep their wording; new ones take the ticket's heading.
- These are kept or left alone, and named as warnings: rows that link no spec or ticket, duplicate rows, a spec or ticket without a row in its map, and files without a known status. The exit code stays 0.
- It refuses to run, and writes nothing, while a map, spec or ticket has conflict markers.
- `status:check` names the sync for each mismatch that it fixes. For a row missing from a map it says to add one, which the sync does not do outside Open follow-ups.
- The rule for map conflicts is in [Worktrees](../../../conventions/coordinator.md#worktrees); the implementer's merge step links to it.
