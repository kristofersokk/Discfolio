# 04: Wish for Editions and Releases from their hearts

**Type:** implementation

**What to build:** An Edition's heart opens the same Format popover for its own wish, a Release's heart switches its wish on and off, and the Wishlist half of the collection dialog goes. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] An Edition's heart is on only for its whole-Edition wish, and changes or removes only that one. Its card shows the chosen hint while its Releases are wished for.
- [ ] A Release's heart adds or removes its wish in one press without a dialog, also when it is the Album's last entry. On phones the Release menu does the same.
- [ ] A Release that is in the Library, or that another Album holds, still cannot be wished for, and the heart says why.
- [ ] A wish for an Edition that no longer exists is refused with 409, and the page then shows the current Editions.
- [ ] "Manage Wishlist", "Edit Wishlist selections" and the dialog's Wishlist code are gone, in the interface and on the server. The Library dialog works as before.
- [ ] The user guide describes the hearts instead of the dialog.
