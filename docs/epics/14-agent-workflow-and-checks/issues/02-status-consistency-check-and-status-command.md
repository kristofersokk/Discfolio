# 02: Status consistency check and status command

**Type:** implementation

**What to build:** A check in `npm run check` that fails when a ticket's status differs between its issue file and its epic map, or an epic's status differs between its spec and the main map; and `npm run status -- NN/MM <status>` (or `NN <status>`) that writes the status to every place it appears, including the main map's open follow-ups.

**Blocked by:** None

**Status:** resolved

- [x] The check names each mismatch with both file paths.
- [x] `npm run status` refuses unknown statuses (see `docs/agents/triage-labels.md` and `docs/agents/issue-tracker.md`).
- [x] Both are tested against fixture folders.
- [x] The issue tracker doc and conventions point to the command.

## Answer

- `scripts/epic-status.mjs` reads and writes statuses: ticket `**Status:**`
  lines, spec `Status:` lines, table rows and numbered-list rows (epic 01's
  map) in the epic maps, the main map's epic rows and its open follow-ups. A
  longer status widens its table column, so the tables stay formatted.
- `npm run status -- NN/MM <status>` or `NN <status>` writes every place and
  refuses unknown statuses and unknown tickets. `npm run status:check`
  (`scripts/status.mjs --check`) names each mismatch with both files and
  statuses, and `npm run check` runs it first.
- Tested in `tests/epic-status.test.ts` against temporary fixture folders. The
  real docs already agreed, so no doc needed fixing.
