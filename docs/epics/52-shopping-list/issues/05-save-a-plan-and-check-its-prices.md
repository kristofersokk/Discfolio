# 05: Save a plan and check its prices

**Type:** implementation

**What to build:** The collector saves a plan as the Shopping list, and can check its prices before buying. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The list keeps items, prices, shipping and orders as saved. Later lookups, changed preferences and removed wishes do not change it unseen.
- [ ] Each item leads to its Offer at the Store.
- [ ] Check prices looks up only Offers older than 24 hours, and then shows each change and the new total.
- [ ] After a change the collector can keep the list with the new prices, or plan again.
- [ ] An Offer that could not be checked, as when its Store is broken, says so and keeps its old price, marked as old.
- [ ] Saving another plan asks first when the list has items that are not ordered, in Discfolio's own dialog.
- [ ] An item can be removed, and the shipping follows.
