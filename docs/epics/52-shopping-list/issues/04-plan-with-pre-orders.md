# 04: Plan with pre-orders

**Type:** implementation

**What to build:** Plans can use pre-orders, as the collector chooses in Settings: leave out, send separately, or waiting is fine up to a limit of days. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] "Send separately" is the default, and the limit starts at 30 days.
- [ ] With "Send separately", a pre-order shares an order only at a Store that sends the rest later for free. A Store's other pre-orders are one order, which pays its own shipping and shows its latest release date.
- [ ] With "Waiting is fine", a shared order is used only when it costs less, and nothing in it waits longer than the limit. A pre-order without a date is never waited for.
- [ ] A Store that does not accept mixed orders gets separate ones with every choice.
- [ ] The Fastest plan separates pre-orders with every choice, and splits them by release date.
- [ ] Of a pre-order and an available Offer for the same wish, Fastest takes the available one.
- [ ] A test covers each choice with each of the three ways a Store treats mixed orders.
