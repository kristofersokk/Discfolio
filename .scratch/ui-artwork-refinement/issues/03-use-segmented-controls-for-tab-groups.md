# 03: Use segmented controls for tab groups

**Type:** implementation

**What to build:** Make Release Format choices and the Album/Artist Search switch easy to scan and operate as consistent tab groups.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Present Release Format groups, including those in collection selection dialogs, and the Album/Artist Search switch as segmented controls.
- [x] Preserve existing selection, loading, and search behavior with meaningful tab and panel relationships and keyboard navigation.
- [x] On narrow screens, allow segments to scroll horizontally rather than wrap, keeping the selected segment visible and reachable.
- [x] Verify keyboard and narrow-screen operation without changing the meaning of the underlying choices.

## Answer

Release Format groups and the Album/Artist Search switch now use Base UI
segmented Tabs with preserved selection/loading behavior, keyboard operation,
and horizontal scrolling on narrow screens.
