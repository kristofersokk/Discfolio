# 06: Keep the focus after undoing a move

**Type:** implementation

**What to build:** Choosing "Undo move" in a Release's ⋯ menu draws the Release again under its derived Edition, and the focus falls back to the page's body, so a keyboard user starts again from the top. Moving a Release through the dialog already gives the focus to the Release's new menu button (`refocusRelease` in `src/app/albums/[id]/catalog-releases.tsx`); an undone move should do the same. Seen at 390 wide while building 23/03; the code is the same at every width.

**Blocked by:** None

**Status:** needs-triage

- [ ] A browser test checks that the focus is on the Release's menu button after its move is undone.
