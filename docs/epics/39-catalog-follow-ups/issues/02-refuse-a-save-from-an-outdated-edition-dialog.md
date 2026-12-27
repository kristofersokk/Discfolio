# 02: Refuse a save from an outdated Edition dialog

**Type:** implementation

**What to build:** The fix for [24/19](../../24-catalog-and-edition-correctness/issues/19-refuse-a-save-from-an-out-of-date-edition-dialog.md). The Library and Wishlist dialogs send the IDs and kinds of the Editions their draft was made from, and `saveEditionSelections` refuses the save with 409 when the Album's shown Editions differ by then. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A test follows the steps in 24/19 and fails first: the Copy stays on its Edition with its `dateAdded`, and nothing is written.
- [x] The same holds for whole-Edition wishes, and for a dialog opened before the Album had any Editions.
- [x] A save goes through when the Editions did not change, and when only an Edition's name did.
- [x] After a 409 the dialog stays open, shows the current Editions with their saved selections, and an alert in it says that the Editions changed and to choose again.

## Answer

The dialog sends `draftEditions`, the IDs and kinds of the Editions its draft was made from. Inside the queued write, `saveEditionSelections` compares them with the Album's shown Editions and answers 409 with `code: 'editions-changed'` before writing anything. The field is required, so no client can skip the check by leaving it out.

After that 409 the dialog loads the saved selections again, drops the unsaved choices, loads the Releases again and shows every current Edition, also when it was opened for one, because that one may be gone. When the page itself already loaded newer Editions while the dialog was open, Save does the same without a request, so the collector is not first asked to confirm removing what only seems deselected.

A dialog that still has an Edition that is hidden by now is refused too. Before, such a save brought the hidden Edition back.

Seen failing first: in `tests/derived-editions.test.ts`, the saves from a dialog opened before the Editions were derived again and before the Album had any Editions, for both lists (200 instead of 409), and the save without `draftEditions` (200 instead of 400); in `tests/outdated-edition-dialog-browser.app.test.ts`, the Library and Wishlist dialogs (the alert never appeared). The third test there, about the removal question, first failed on a wrong menu label in the test, so it was not seen failing for its own reason. The rename test passed before too and guards against refusing too much.

Built look, after pressing Save in a dialog opened for the Deluxe edition alone while another tab made Editions. New are the text above the buttons, the same text in the toast, and the full list of Editions with their saved selections:

![Outdated dialog, desktop](../screenshots/39-02/outdated-dialog-1280.png)

![Outdated dialog, mobile](../screenshots/39-02/outdated-dialog-390.png)

The lost keyboard focus after any failed save was there before and is [09](./09-keep-the-focus-when-a-dialog-save-fails.md).
