# 02: Refuse a save from an outdated Edition dialog

**Type:** implementation

**What to build:** The fix for [24/19](../../24-catalog-and-edition-correctness/issues/19-refuse-a-save-from-an-out-of-date-edition-dialog.md). The Library and Wishlist dialogs send the IDs and kinds of the Editions their draft was made from, and `saveEditionSelections` refuses the save with 409 when the Album's shown Editions differ by then. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A test follows the steps in 24/19 and fails first: the Copy stays on its Edition with its `dateAdded`, and nothing is written.
- [ ] The same holds for whole-Edition wishes, and for a dialog opened before the Album had any Editions.
- [ ] A save goes through when the Editions did not change, and when only an Edition's name did.
- [ ] After a 409 the dialog stays open, shows the current Editions with their saved selections, and an alert in it says that the Editions changed and to choose again.
