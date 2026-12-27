# 04: Show the pointer cursor on every control

**Type:** implementation

**What to build:** Every enabled control in the app shows the pointer cursor, through one global rule instead of one per class. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Enabled buttons, links, tabs, menu items, selects, checkboxes, switches and radio buttons with their labels, and expanders have the pointer cursor.
- [ ] Disabled controls keep the not-allowed cursor and pending ones the wait cursor. Text fields and Skeletons are unchanged.
- [ ] Rules that only repeated the pointer cursor for one class are gone.
- [ ] A browser test checks every control on the Library, Wishlist, Search, Artist and Album pages, the Library dialog and the component gallery, and fails on a new one without the cursor.
