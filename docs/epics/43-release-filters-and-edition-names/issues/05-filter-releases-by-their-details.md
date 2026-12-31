# 05: Filter Releases by their details

**Type:** implementation

**What to build:** Filters for Packaging, disc count, track count and country replace the text field and the sort of the Releases list, in the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 03

**Status:** ready-for-agent

- [ ] A filter appears only when the Album's Releases differ in its detail, and stays while it is used or while more Releases load.
- [ ] Several values of one filter show the Releases of each. Different filters and the Format tab all have to match.
- [ ] Releases with an unknown detail are under "Unknown", apart from those without Packaging and from digital ones without a disc count. A Release of several countries is found under each.
- [ ] The Releases are always newest first. The text field, the sort and their code are gone from this list, while other pages keep theirs.
- [ ] When no Release matches, the list says so and offers to clear the filters.
- [ ] The number of Releases shown is announced after a change, and the filters work by keyboard and at 390 wide.
- [ ] The bar, its counts, "Clear", the list of each filter and the wording are those of the [Answer of 01](./01-choose-the-release-filters.md#answer).
- [ ] The bar's width does not change when values are chosen. At 1280 wide it stands beside the Format tabs, and at 390 and 360 wide it is one line without sideways scrolling, with targets of at least 24 by 24 px.
- [ ] An open list stays inside the screen and above the phone's bottom navigation.
- [ ] A filter with more than 10 values has a search field, and its values stand most common first, with "Digital (no disc count)", "No packaging" and "Unknown" last.
- [ ] Opening and closing a list is animated, except with reduced motion.
- [ ] The checks that the Answer of 01 leaves to this ticket are done: keyboard use and focus in the lists, screen readers, and 32px root text.
- [ ] The user guide describes the filters.
