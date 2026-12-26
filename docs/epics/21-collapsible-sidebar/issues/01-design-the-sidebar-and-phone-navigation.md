# 01: Design the sidebar and phone navigation

**Type:** design

**What to build:** Two throwaway prototypes of the expanded and collapsed sidebar (icon strip with tooltips and count badges, toggle in its header) and of the phone navigation. Desktop crops first, then phone; iterate until the user approves.

**Blocked by:** None

**Status:** resolved

- [x] Prototypes and screenshots follow the conventions' visual design rule.
- [x] The chosen design and its screenshots are recorded in the Answer.

## Answer

The user chose **B1, the quiet floating panel**, for desktop and **P1, the
floating bottom bar**, for phones. The design is final.

### Rounds

1. Desktop: A, a refined full-height column, against B, a floating rounded
   panel. The user chose B and asked to iterate on it.
2. Desktop: B1 (quiet: tinted active row, plain counts) against B2 (warm:
   filled bronze row, count chips). The user chose B1.
   Phone: the user asked for a bottom bar instead of the top bar with a drawer
   that round 1 had sketched. P1 (floating bar, in B1's style) against P2 (bar
   attached to the bottom edge, in B2's style). The user chose P1.

### Screenshots

The red outline marks the navigation; it is not part of the design.

- [Desktop, expanded](../screenshots/21-01/desktop-expanded-1280.png)
- [Desktop, collapsed, Wishlist tooltip open](../screenshots/21-01/desktop-collapsed-1280.png)
- [Phone, top of the Library page](../screenshots/21-01/phone-top-390.png)
- [Phone, end of the page](../screenshots/21-01/phone-end-390.png)

### Both layouts

Colours are the theme tokens of `src/app/theme.css`.

- Active page: background of `tertiary` at 14% over transparent, text and icon
  `tertiary`, label weight 700 (others 500). The Library and Wishlist icons are
  `filled`; the Search icon's stroke grows from 1.8 to 2.8. The state is
  therefore not marked by colour alone. `aria-current="page"` stays.
- Hover on the other items: `foreground` at 7%.
- Items have a 0.75rem corner radius and 1.25rem icons.
- Counts are plain tabular numbers, 0.75rem, weight 500, `muted-foreground`,
  with no chip, border or collection colour, also on the active item.

### Desktop sidebar

- A floating panel: `surface`, radius 1.25rem, padding 0.75rem, no border,
  inset 0.75rem from the top, left and bottom, sticky with a height of
  `100vh - 1.5rem`. It takes 15.5rem of the layout expanded and 5rem
  collapsed, including the 0.75rem left inset.
- Header order: toggle, then the brand (1.75rem mark, "Discfolio" at
  1.125rem) with no gap between them, so the mark starts where the item labels
  start. A 1px `border` divider follows, with 0.75rem above it and 1rem below
  it to the first item.
- Toggle: a ghost `Button`, 2.75rem and round, `muted-foreground`, a 1.25rem
  panel icon whose chevron points the way the panel will move. It leads the
  header and keeps the same place in both forms. Its name is "Sidebar", with
  `aria-expanded`.
- Items: 2.75rem tall, 0.4rem apart, 0.75rem side padding and gap between
  icon, label and count; the count is at the right end.
- Collapsed: panel side padding 0.5rem. The header is a column, 0.5rem apart:
  the toggle, then the brand mark without the name. Items are 3rem wide and
  centred, on the same vertical axis as the toggle and mark. Library and
  Wishlist stack the count under the icon (3.5rem tall, 0.25rem gap), so a
  three-digit count never covers the icon; Search stays 2.75rem.
- Tooltip, collapsed only, on hover and keyboard focus: a pill to the right of
  the item, 1.25rem away and vertically centred, `surface` with a 1px `input`
  border and an arrow, 0.875rem. It gives the name and, for Library and
  Wishlist, "N albums" in `muted-foreground`.

### Phone

- No sidebar and no drawer. A brand row at the top (mark and name as above,
  at least 2.75rem tall, padding 0.9rem 1.25rem 0) scrolls away with the page;
  the page's top padding is 1rem under it.
- Bottom bar: `surface`, radius 1.25rem, padding 0.35rem, fixed 0.75rem from
  the left, right and bottom (plus `env(safe-area-inset-bottom)`), shadow
  `0 0.25rem 1.5rem rgb(0 0 0 / 55%)`.
- Library, Wishlist and Search in three equal columns, 0.25rem apart, each
  3.5rem tall: the icon above the label, with the count beside the label
  (0.35rem apart). Text is 0.8125rem.
- The bar is under dialogs and menus (z-index 15 in the prototype). The page
  has 7rem of bottom padding and 6rem of bottom scroll padding, each plus the
  safe area, so neither the end of the page nor a focused control is hidden.
  Toasts are at the top and unaffected.

### Reference

The branch `prototype/21` (commit `ec545a7`) has the throwaway code:
`src/app/proto-navigation.tsx` and `.css`, shown with `?nav=b1` and
`?phone=p1`. It is a reference for the look only and is not merged.

### Left for the build

- A proper tooltip component; the prototype's are CSS stand-ins.
- `viewport-fit=cover`, without which the safe-area inset is always zero.
- Tablet widths: not prototyped, and the width where the bottom bar gives way
  to the sidebar is open (the app's phone layout ends at 30rem, its sidebar
  layout starts at 48rem).
- Keyboard operation, focus indicators and contrast: not checked.
- Loading and unavailable counts: the prototype hides them.
