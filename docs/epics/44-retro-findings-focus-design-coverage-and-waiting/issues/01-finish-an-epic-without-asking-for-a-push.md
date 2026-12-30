# 01: Finish an epic without asking for a push

**Type:** implementation

**What to build:** The conventions stop making agents ask the user to push `main` and wait for CI after an epic lands. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] [Landing an epic](../../../conventions/coordinator.md#landing-an-epic) no longer asks for a push or for `npm run ci:status` afterwards. It says that an epic is done when the local checks pass, and that agents run `npm run ci:status` when the user asks about CI.
- [x] It still says that agents do not push.
- [x] The report of a landed epic still names, under Done, anything that only CI can test.
- [x] No other convention or project skill asks for a push.

## Answer

[Landing an epic](../../../conventions/coordinator.md#landing-an-epic) now says that an epic is done when the local checks pass, and that agents do not push, ask for a push or wait for CI. `npm run ci:status` runs only when the user asks about CI, and the report names what only CI can test under Done. A search of the other conventions, docs and project skills found no other request for a push: `/cleanup` mentions `git push` only for deleting a remote branch after approval.
