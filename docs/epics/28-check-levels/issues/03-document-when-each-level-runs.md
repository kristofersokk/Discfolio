# 03: Document when each check level runs

**Type:** implementation

**What to build:** The conventions and the agent's memory notes describe the three levels and when each runs. Always: only the full `npm run check` must run in the background; `check:quick` and `check:normal` may run in the foreground. Workflow: quick while coding, together with the test files being changed; normal once per ticket, after merging the integration branch into the ticket branch, in place of the full check; full once per epic before merging into `main`, and after a merge that combines separate tickets that touched the UI. Code: define an app test (starts the real app, a demo, a browser or a build), its `.app.test.ts` naming, the guard, and that app tests run only in the full check. Update the memory notes in `~/.claude/projects/c--Users-krist-Dev-Personal-Discfolio/memory/` that mention running checks per ticket. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Always says that only the full check must run in the background.
- [ ] Workflow says which level runs when, and no longer asks for the full check once per ticket.
- [ ] Code defines an app test and its naming in the testing rules.
- [ ] The conventions index and `docs/development.md` mention the new commands.
- [ ] Memory notes about running checks match the new levels.
- [ ] `npm run check:quick` passes.
