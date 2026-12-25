# 09: Custom colour palette only

**Type:** implementation

**What to build:** Disable Tailwind's default colour palettes (`--color-*: initial;` in `@theme`) so only the custom tokens approved in the [18/02 Answer](./02-design-the-collection-actions-and-buttons.md) exist. Replace today's tokens (including `brand`, `accent`, `library`, `library-hover`, `library-mark` and the amber primary) with that palette: ivory primary, green secondary (the owned colour), yellow tertiary (also links, ring and pending), gold wishlist, destructive, and each token's foreground. Library-related styling uses `secondary`. No other visual change beyond the palette.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A default palette class such as `bg-red-500` produces no CSS (tested).
- [ ] The theme holds only the 18/02 tokens; no `library`, `library-mark` or `brand` token remains.
- [ ] Every use of a removed token moves to its replacement; nothing else changes visually.
- [ ] Desktop 1280 and phone 390 screenshots of the Album page, Library and dialog match the current layout.
- [ ] All checks pass.
