# 02: Confirm in Discfolio's own dialog

**Type:** implementation

**What to build:** Every confirmation that now uses the browser's dialog uses one shared confirmation dialog in the design chosen in 01, and says what really happens. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Removing Copies and discarding unsaved edits are confirmed in the shared dialog. It names what is removed, and its button names the action.
- [ ] Cancel and Escape change nothing. The focus goes back to the control that asked, also when the dialog opened from the Library dialog, which stays open with its choices.
- [ ] No text, server message or comment says that removing the last entry deletes Album data. A test shows that an Album's details, a renamed Edition and a moved Release are still there after the last entry is removed and the Album is added again.
- [ ] The roadmap says that this data is kept.
- [ ] A lint rule refuses `alert`, `confirm` and `prompt` of the browser, and `docs/conventions/ui.md` has the rule.
- [ ] The dialog is shown in the component gallery.
