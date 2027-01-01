# 03: Show shipping to my country

**Type:** implementation

**What to build:** The collector sets their country and Delivery methods in Settings, and each Offer on an Album page shows what shipping it would cost. Build the design chosen in 01 with the prices from 02. See the [spec](../spec.md).

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] The definition's schema takes shipping rules, mixed orders and the date of the last check, and refuses gaps or overlaps in the price steps.
- [ ] One function gives the cost of an order from its items, country and accepted methods. Tests cover price steps, the free amount exactly at its limit, weight, several Discs, and the jpc example of two CDs of 100 g at 2.99 plus 2.00 per kg, which costs 3.39.
- [ ] Without a country, prices are shown without shipping, and a hint leads to the setting.
- [ ] A Store that does not deliver there says so, and one whose shipping is not known says that. Neither shows a total.
- [ ] Pickup is used only when it is accepted explicitly.
- [ ] The Delivery method behind a cost, and the date of the prices, can be seen.
- [ ] The guide for adding and repairing a Store covers shipping rules. The demo and the user guide show shipping.
