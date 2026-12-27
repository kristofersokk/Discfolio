# 04: Keep the focus after undoing a move

**Type:** implementation

**What to build:** The fix for [23/06](../../23-ui-follow-ups/issues/06-keep-the-focus-after-undoing-a-move.md). After "Undo move" in a Release's ⋯ menu, the focus goes to the Release's new menu button, as it does after the move dialog (`refocusRelease` in `src/app/albums/[id]/catalog-releases.tsx`). See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A browser test checks that the focus is on the Release's menu button after its move is undone.
- [ ] An undo that fails leaves the focus on the menu button.
