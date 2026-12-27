# 11: Keep an Edition opened for "Move here" out of the save

**Type:** implementation

**What to build:** Found while building [08](./08-show-and-move-a-copy-whose-release-moved.md) and decided with the user on 2026-12-27. In the collection dialog an Edition must be switched on to reach its exact Release picker. When the user presses "Move here" there and then "Save selections" with nothing else ticked in that Edition, a wish for the whole Edition is saved too. Instead, after a successful move the Edition counts as chosen through the moved Release only, unless the user ticks something else in it. No look changes. See the [spec](../spec.md).

**Blocked by:** 08

**Status:** claimed

- [ ] Wishlist dialog: after switching the Edition on, "Move here" and "Save selections", only the moved wish exists, with its `dateAdded`.
- [ ] The Library dialog gives the matching result: only the moved Copies, no extra Copy.
- [ ] An Edition that already had a whole-Edition wish or other selections before the dialog opened keeps them, and anything else the user ticked, before or after the move, is still saved.
- [ ] A failed move changes nothing in the draft.
- [ ] The dialog shows what will be saved: the switch and checkboxes after the move agree with it, and closing without other changes does not ask to discard unsaved changes.
