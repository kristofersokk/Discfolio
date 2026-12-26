# 06: Check commit subjects

**Type:** implementation

**What to build:** A `commit-msg` hook in `.githooks/` refuses a commit that changes an epic's folder without that epic's number in its subject. One commit claimed three epics without a prefix. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] When the staged files include `docs/epics/NN-*/`, the subject must start with `NN: ` or `NN/MM: ` for one of those epics. The message names the expected form.
- [ ] A commit that changes no epic folder, and a merge commit, is not checked.
- [ ] Tested through an exported function with subjects and file lists.
- [ ] [Starting an epic](../../../conventions/coordinator.md#starting-an-epic) says that each epic is claimed in a commit of its own, and [Always](../../../conventions/always.md) mentions the hook in at most one clause.
