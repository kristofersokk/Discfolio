# 09: Custom colour palette only

**Type:** implementation

**What to build:** Disable Tailwind's default colour palettes (`--color-*: initial;` in `@theme`) so only the custom tokens approved in the [18/02 Answer](./02-design-the-collection-actions-and-buttons.md) exist. Replace today's tokens (including `brand`, `accent`, `library`, `library-hover`, `library-mark` and the amber primary) with that palette: ivory primary, green secondary (the owned colour), yellow tertiary (also links, ring and pending), gold wishlist, destructive, and each token's foreground. Library-related styling uses `secondary`. No other visual change beyond the palette.

**Blocked by:** 02

**Status:** resolved

- [x] A default palette class such as `bg-red-500` produces no CSS (tested).
- [x] The theme holds only the 18/02 tokens; no `library`, `library-mark` or `brand` token remains.
- [x] Every use of a removed token moves to its replacement; nothing else changes visually.
- [x] Desktop 1280 and phone 390 screenshots of the Album page, Library and dialog match the current layout.
- [x] All checks pass.

## Answer

The theme now holds only the 18/02 tokens (`src/app/theme.css`):
`background`, `surface`, `border`, `input` (the control border `#6b7d71`),
`foreground`, `muted-foreground`, `primary`, `secondary`, `tertiary`,
`wishlist` (with `wishlist-mark`), `destructive`, `ring`, each with a
foreground where the design has one. `--color-*: initial;` removes Tailwind's
default palette; a test (`tests/theme-palette.test.ts`) builds the CSS with
Tailwind and checks that `bg-red-500` and the other defaults produce nothing,
that every approved token has a utility, and that the removed tokens have none.

Mapping of the removed tokens: `brand` to `tertiary`; `library`,
`library-foreground` and `library-mark` to `secondary` and
`secondary-foreground`; `accent` (hover fill) to `border`; `muted` and
`card`/`popover` to `surface`; `error-indicator` to `destructive` (3.1:1 on the
background); `library-hover` and `wishlist-hover` to a `color-mix` of the
token with white. The old grey `secondary` is now green, `primary` is ivory,
and the Button's link variant uses `tertiary`, so it keeps its yellow.

Not changed here: button variants and sizes (18/03) and the collection
actions (18/05), so the Album hero's Library icon and the dialog's Edition
switches still show yellow (the old `brand`, now `tertiary`) until 18/05 makes
the owned state green.

Demo-mode screenshots, layout unchanged: [Album 1280](../screenshots/18-09/18-09-album-1280.png),
[Album 390](../screenshots/18-09/18-09-album-390.png),
[Library 1280](../screenshots/18-09/18-09-library-1280.png),
[Library 390](../screenshots/18-09/18-09-library-390.png),
[dialog 1280](../screenshots/18-09/18-09-dialog-1280.png),
[dialog 390](../screenshots/18-09/18-09-dialog-390.png).

![Album 1280](../screenshots/18-09/18-09-album-1280.png)

![Album 390](../screenshots/18-09/18-09-album-390.png)
