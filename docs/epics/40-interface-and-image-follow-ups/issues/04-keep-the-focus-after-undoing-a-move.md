# 04: Keep the focus after undoing a move

**Type:** implementation

**What to build:** The fix for [23/06](../../23-ui-follow-ups/issues/06-keep-the-focus-after-undoing-a-move.md). After "Undo move" in a Release's ⋯ menu, the focus goes to the Release's new menu button, as it does after the move dialog (`refocusRelease` in `src/app/albums/[id]/catalog-releases.tsx`). See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A browser test checks that the focus is on the Release's menu button after its move is undone.
- [x] An undo that fails leaves the focus on the menu button.

## Answer

"Undo move" now sets the same `refocusRelease` in `src/app/albums/[id]/catalog-releases.tsx` as the move dialog, through a new `onUndone` of `ReleaseMoveMenuItems`. It is set only once the undo has succeeded, so a failed undo changes nothing: the closing menu has already given the focus back to its button. As with the dialog, a focus that the user has moved elsewhere in the meantime stays there.

Test: `tests/edition-corrections-browser.app.test.ts` undoes a move with the keyboard, first with a failed answer and then for real. Seen failing before the change at "the focus after an undone move"; the failed undo already kept the focus, and the test now guards that.

Reviewed in the demo at both widths, right after undoing a move with the keyboard. The rings around the menu button and the row are the app's own: [1280 wide](../screenshots/40-04/undone-move-1280.png), [390 wide](../screenshots/40-04/undone-move-390.png). They were taken with a script, because `npm run shot` cannot press a key. Not tested with a screen reader.
