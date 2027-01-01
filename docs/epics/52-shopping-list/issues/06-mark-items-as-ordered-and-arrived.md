# 06: Mark items as ordered and arrived

**Type:** implementation

**What to build:** The collector marks an order or a single item as ordered, and adds what arrived to the Library. See the [spec](../spec.md).

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] A whole order can be marked at once, and each mark can be taken back.
- [ ] Wishes of ordered items are left out of plans, and the page says so. They stay on the Wishlist.
- [ ] Saving another plan keeps ordered items.
- [ ] "Arrived" opens the Library dialog with the Album, Format and confirmed Release filled in. The item leaves the list once the Copy is saved, and stays if the dialog is closed.
- [ ] The wishes that the new Copy fulfils are handled as after any other Copy.
- [ ] An item whose Album, Edition or Release has changed since can still be added or removed.
