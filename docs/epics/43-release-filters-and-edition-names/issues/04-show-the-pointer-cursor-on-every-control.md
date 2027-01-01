# 04: Show the pointer cursor on every control

**Type:** implementation

**What to build:** Every enabled control in the app shows the pointer cursor, through one global rule instead of one per class. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Enabled buttons, links, tabs, menu items, selects, checkboxes, switches and radio buttons with their labels, and expanders have the pointer cursor.
- [x] Disabled controls keep the not-allowed cursor and pending ones the wait cursor. Text fields and Skeletons are unchanged.
- [x] Rules that only repeated the pointer cursor for one class are gone.
- [x] A browser test checks every control on the Library, Wishlist, Search, Artist and Album pages, the Library dialog and the component gallery, and fails on a new one without the cursor.

## Answer

- One rule in the base layer of `globals.css` gives the pointer to buttons, selects, expanders, checkboxes, radio buttons, their labels and the elements with such a role, unless they are `:disabled` or `aria-disabled`. Links have it from the browser.
- It is in the base layer because rules outside a layer win over every utility, so the wait and not-allowed cursors of the shared `Button` would have lost to it.
- The pointer is gone from `.format-pill`, `.collection-menu-item`, the segmented tabs and their chevrons, the Edition switch, the Library dialog's checkboxes and expander, and the Move dialog's choices. `.clickable-card` keeps it: a card is no control of its own.
- A disabled checkbox or switch of the Library dialog, as while it saves, had the pointer and now has the default cursor. An exact Release that cannot be chosen keeps the not-allowed one.
- `wrongCursors` in `tests/support/control-cursors.ts` lists the controls of a page with a wrong cursor. `control-cursors-browser.app.test.ts` runs it on the pages, menus and dialogs, also while a wish is saved, and `component-gallery-browser.app.test.ts` on the gallery with its pending and disabled buttons. It also covers roles that the rule does not, such as a slider, so that a new kind of control fails.

There are no pictures, as a screenshot has no cursor.

**Seen failing first:** both tests, with a `default` cursor on every shared `Button` of the gallery. No test was removed or weakened.
