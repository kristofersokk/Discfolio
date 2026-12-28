# 01: Finish an epic without asking for a push

**Type:** implementation

**What to build:** The conventions stop making agents ask the user to push `main` and wait for CI after an epic lands. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] [Landing an epic](../../../conventions/coordinator.md#landing-an-epic) no longer asks for a push or for `npm run ci:status` afterwards. It says that an epic is done when the local checks pass, and that agents run `npm run ci:status` when the user asks about CI.
- [ ] It still says that agents do not push.
- [ ] The report of a landed epic still names, under Done, anything that only CI can test.
- [ ] No other convention or project skill asks for a push.
