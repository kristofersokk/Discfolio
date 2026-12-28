# 01: Refuse a save when the saved selections changed

**Type:** implementation

**What to build:** The fix for [39/12](../../39-catalog-follow-ups/issues/12-do-not-let-a-stale-dialog-undo-another-tab.md). A save from the collection dialog is refused with 409 when the Album's Copies or wishes are no longer those its draft was made from, and the dialog starts over from the current ones, as it does since [39/02](../../39-catalog-follow-ups/issues/02-refuse-a-save-from-an-outdated-edition-dialog.md) when the Editions changed. Removing an exact wish never adds a Copy. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A test follows the steps in 39/12 and fails first: a Release is owned and wished for, its Copy is deleted elsewhere, and saving the removal of its wish adds no Copy.
- [ ] The server also adds no Copy for a Release that the request names only to remove its wish.
- [ ] A save is refused, and nothing is written, when a whole-Edition Copy or wish, or an exact one, was added or removed since the draft was made. The comparison is inside the queued write.
- [ ] After the 409 the dialog stays open with the current selections, and an alert says that they changed and to choose again.
- [ ] "Move here" in the open dialog does not make its next save outdated.
- [ ] A save goes through when nothing changed.
