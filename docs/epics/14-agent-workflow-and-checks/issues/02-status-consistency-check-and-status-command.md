# 02: Status consistency check and status command

**Type:** implementation

**What to build:** A check in `npm run check` that fails when a ticket's status differs between its issue file and its epic map, or an epic's status differs between its spec and the main map; and `npm run status -- NN/MM <status>` (or `NN <status>`) that writes the status to every place it appears, including the main map's open follow-ups.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The check names each mismatch with both file paths.
- [ ] `npm run status` refuses unknown statuses (see `docs/agents/triage-labels.md` and `docs/agents/issue-tracker.md`).
- [ ] Both are tested against fixture folders.
- [ ] The issue tracker doc and conventions point to the command.
