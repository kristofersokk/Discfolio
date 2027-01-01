# 02: Plan the cheapest purchase

**Type:** implementation

**What to build:** A page that works out the Best value and Cheapest plans for the chosen wishes, with each Store's order, its shipping and the total. Pre-orders are left out until 04. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The planner is one pure function. On at least 1,000 small random cases its plans cost the same as the best of all combinations.
- [ ] Named cases: a dearer item that makes shipping free, one order that is cheaper than two cheaper Offers, shipping by weight, and a preference that is worth its extra price in Best value but not in Cheapest.
- [ ] An Offer that satisfies an Album wish and a Release wish is bought once. A vinyl wish for an Album and a CD wish for its Release are two purchases.
- [ ] All wishes are chosen at first, and each can be left out. The choice is kept.
- [ ] Each item shows what leaving it out would save, including shipping.
- [ ] Wishes that no Offer satisfies are listed, and so is the number that accepting a match would satisfy, with a way there.
- [ ] Without a country the page asks for it. A Store whose shipping to it is not known is left out, and the page says so.
- [ ] 200 wishes at 10 Stores are planned within two seconds, and the server answers other requests meanwhile.
- [ ] The demo has a Wishlist for the cases of 01, linked from `/demo`. The user guide describes the page.
