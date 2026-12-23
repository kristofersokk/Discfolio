# 04: Stable test hooks for the collection icons

**Type:** implementation

**What to build:** `LibraryIcon` and `WishlistIcon` expose `data-slot="collection-icon"` and `data-filled`, and browser tests use them instead of SVG shapes, fill attributes or markup order. The conventions say browser tests find elements by role, accessible name or `data-slot`.

**Blocked by:** None

**Status:** resolved

- [x] No browser test selects `path`, `rect`, `svg[fill=…]` or relies on the order of shapes inside an icon.
- [x] The alignment test in `tests/exact-release-browser.test.ts` measures the icon through its hook.
- [x] The conventions' Testing section has the selector rule.

## Answer

- `LibraryIcon` and `WishlistIcon` (through their shared wrapper in
  `src/app/collection-icons.tsx`) render `data-slot="collection-icon"` and
  `data-filled="true|false"` on the `svg`. The visuals are unchanged, and no
  `data-icon` was needed because the tests find the icons by their button.
- Rewritten: `tests/release-row-actions-browser.test.ts` selects the icons by
  `data-slot` and `data-filled` instead of `svg[fill=…]`;
  `tests/exact-release-browser.test.ts` measures the alignment from the icon's
  `data-slot` box, not from its first `rect`. No other browser test selects
  collection icon internals.
- The conventions' Testing section has the selector rule.
- No visible UI changed, so there are no screenshots.
