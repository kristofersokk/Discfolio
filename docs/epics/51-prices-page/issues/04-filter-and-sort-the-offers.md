# 04: Filter and sort the Offers

**Type:** implementation

**What to build:** The Prices page can be filtered by Format, Store, Availability, match and text, and sorted. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Sold out is left out at first, and the filter shows that it is.
- [ ] Values of one filter are alternatives, and different filters all have to match. A filter with fewer than two values is not shown.
- [ ] Sorting offers preferences, price, Album, Artist and date added. Wishes without an Offer come last when sorting by price or preferences.
- [ ] Filters and sorting are kept in the address, and returning from an Album restores them with the place on the page.
- [ ] A filter that matches nothing says so and offers to clear the filters.
- [ ] With 200 wishes of 10 Offers each, a change of filter shows without a noticeable wait.
