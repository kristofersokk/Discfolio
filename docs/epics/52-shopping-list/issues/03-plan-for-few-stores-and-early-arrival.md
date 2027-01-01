# 03: Plan for few Stores and early arrival

**Type:** implementation

**What to build:** The plans Fewest stores and Fastest, shown beside the other two with total, number of Stores and arrival. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Fewest stores never leaves out a wish to save a Store. Among equal numbers it takes the best value.
- [ ] Fastest takes for each item the Offer that arrives first, by the later end of its range, and then the best value. One slow item does not change the choice for the others.
- [ ] Arrival counts working days where the Store does, and says "unknown" where a part is unknown.
- [ ] Equal plans are shown once, with all their names.
- [ ] Both plans are compared with all combinations on small random cases, as in 02.
- [ ] On a phone the plans can be compared without scrolling sideways.
