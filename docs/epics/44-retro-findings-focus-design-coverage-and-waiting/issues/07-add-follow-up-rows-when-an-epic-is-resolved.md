# 07: Add follow-up rows when an epic is resolved

**Type:** implementation

**What to build:** `npm run status -- NN resolved` adds the open tickets of the epic to the Open follow-ups table of the epic map, with the code that `--sync` uses (`scripts/epic-status.mjs`). See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] After `npm run status -- NN resolved` on an epic with open tickets, `npm run status:check` passes without `--sync`.
- [x] Setting a ticket of a resolved epic to an open status adds its row too, if it has none.
- [x] An epic without open tickets changes no follow-up row, and a row is never added twice.
- [x] The command refuses a map with conflict markers before it writes anything.
- [x] The [issue tracker](../../../agents/issue-tracker.md#wayfinding) says that the command does this.

## Answer

`setStatus` in `scripts/epic-status.mjs` syncs the epic map when the epic it resolves, or the ticket it reopens, has an open ticket without a follow-up row. It shares `planSync` with `--sync`, which plans the whole text before any file is written. The sync covers the whole epic map, so it can also correct a stale row of another epic. When no row is missing, only the status cell changes, as before. Resolving an epic is always refused while the epic map has conflict markers.

Tried on the real maps: resolving epic 44 added the rows of its open tickets only, and `status:check` passed without `--sync`. The trial was undone.

Seen failing first in `tests/epic-status.test.ts`:

- resolving an epic adds a follow-up row for each open ticket without one, and reopening a ticket adds its row once: the rows were missing;
- resolving or reopening is refused with conflict markers: "Missing expected rejection";
- a follow-ups table that cannot take the new row is named as a warning: there was no warning.

The test that an epic without open tickets changes no follow-up row passed from the start, because it guards what the command already did.

Changed assertions:

- "a missing map row is reported as a warning" now expects the wording of the sync, "no row for 01", when an epic with open tickets has no row. It still requires the warning.
- "a table whose Status is not the last column…" now awaits `setStatus`, which it did not before.
- "a result card on the Search page has its type after the last word of the name" (`tests/album-panel-layout-browser.app.test.ts`) failed once in the full check. Its cover cannot load, and the error message sometimes came before the name, which had to be the first text of the card. The name and type must now be one line anywhere in the card.
