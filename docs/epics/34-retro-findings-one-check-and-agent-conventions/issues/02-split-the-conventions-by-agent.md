# 02: Split the conventions by agent

**Type:** implementation

**What to build:** Each kind of agent has one conventions file with the rules it needs: coordinator, implementer, reviewer and planner, beside `always.md` for every session. `code.md` and `ui.md` stay as shared reference, and `workflow.md` is gone. A coordinator's prompt can point an implementer to `implementer.md` and the ticket, with nothing to repeat. Use the `writing-for-agents` skill for the wording. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] `docs/conventions/` has `coordinator.md`, `implementer.md`, `reviewer.md` and `planner.md`, and `workflow.md` is removed.
- [ ] An implementer needs only `always.md`, `implementer.md` and the ticket's own links to finish a ticket; `code.md` and `ui.md` are read when the ticket touches code or UI.
- [ ] `implementer.md` covers what the coordinator repeated in every prompt of epics 29 and 30: the base branch, working only in the given worktree with absolute paths, claiming, test-first work, merging the integration branch, the full check, resolving, commit subjects, recording out-of-scope problems, leaving nothing running, and a short report that names what was not verified.
- [ ] Rules that only a review enforces are in `reviewer.md`.
- [ ] Each rule is in one file, and the others link to it. The Answer lists every rule of `workflow.md` with its new place, or why it was dropped.
- [ ] CLAUDE.md, `docs/conventions.md`, `docs/agents/`, the project skills, script comments and open epics point to the new files, and no link to `workflow.md` is left outside resolved epics.
- [ ] The implement-epic skill tells the coordinator to give each subagent its role's file.
