# 11: Keep an Edition opened for "Move here" out of the save

**Type:** implementation

**What to build:** Found while building [08](./08-show-and-move-a-copy-whose-release-moved.md) and decided with the user on 2026-12-27. In the collection dialog an Edition must be switched on to reach its exact Release picker. When the user presses "Move here" there and then "Save selections" with nothing else ticked in that Edition, a wish for the whole Edition is saved too. Instead, after a successful move the Edition counts as chosen through the moved Release only, unless the user ticks something else in it. No look changes. See the [spec](../spec.md).

**Blocked by:** 08

**Status:** resolved

- [x] Wishlist dialog: after switching the Edition on, "Move here" and "Save selections", only the moved wish exists, with its `dateAdded`.
- [x] The Library dialog gives the matching result: only the moved Copies, no extra Copy.
- [x] An Edition that already had a whole-Edition wish or other selections before the dialog opened keeps them, and anything else the user ticked, before or after the move, is still saved.
- [x] A failed move changes nothing in the draft.
- [x] The dialog shows what will be saved: the switch and checkboxes after the move agree with it, and closing without other changes does not ask to discard unsaved changes.

## Answer

After a successful move, an Edition that was switched on only to reach its exact Releases is switched off again, with the picker still open and the moved Release ticked. This is what the dialog shows when it is opened again later. Without outlines, at 1280 and 390 px: Wishlist ([1280](../screenshots/39-11/wishlist-after-move-1280.png), [390](../screenshots/39-11/wishlist-after-move-390.png)) and Library ([1280](../screenshots/39-11/library-after-move-1280.png), [390](../screenshots/39-11/library-after-move-390.png)).

- The switch stays on when the Edition had a whole-Edition entry when the dialog opened, when its exact Releases were already open without the switch (the dialog was opened from a Release row, or an earlier move switched it off), so that the user switched it on for the Edition itself, when a format is ticked, or when "Also add an unspecified Release" is ticked.
- Other exact Releases that were ticked stay ticked and are saved, with the switch off. To also want or own the whole Edition, the user switches it on again.
- A format that is ticked before the move and unticked after it leaves the switch on, and so a wish for any format: ticking it had chosen the whole Edition, and the switch shows it.
- "Remove … from Wishlist" for an exact Release is now saved also while its Edition is switched off. Before, such a tick was dropped when the dialog was opened from a Release row.

- The answer to a move changes only the draft it was pressed in. The dialog can be closed before the answer comes, and one opened since keeps its choices.

The epic's review found the last point and the case of the already open Releases; both were fixed after it.

Tests seen failing first, in `moved-release-draft-browser.app.test.ts`:

- Wishlist: a second wish without a Release was saved beside the moved one. The same extra wish appeared after another Release was ticked and unticked.
- Library: the Edition was still switched on after the move. No extra Copy was saved before this ticket either.
- The wish ticked for removal was still there after the save.
