# 04: Stable test hooks for the collection icons

**Type:** implementation

**What to build:** `LibraryIcon` and `WishlistIcon` expose `data-slot="collection-icon"` and `data-filled`, and browser tests use them instead of SVG shapes, fill attributes or markup order. The conventions say browser tests find elements by role, accessible name or `data-slot`.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] No browser test selects `path`, `rect`, `svg[fill=…]` or relies on the order of shapes inside an icon.
- [ ] The alignment test in `tests/exact-release-browser.test.ts` measures the icon through its hook.
- [ ] The conventions' Testing section has the selector rule.
