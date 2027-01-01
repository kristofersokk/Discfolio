# 05: Turn Stores on and off

**Type:** implementation

**What to build:** Settings lists all Stores with their state, and each can be turned off. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] All Stores are on at first, and so is one that an update adds.
- [ ] A Store that is off gets no requests and shows no Offers, lowest prices or search link. Turned on again, its stored Offers are back.
- [ ] A broken Store says since when, and that its prices are old. The Prices section says the same beside them.
- [ ] A refusing Store says when it is tried again.
- [ ] Stores that cannot be read are marked as links only.
- [ ] The user guide says what the states mean, and names the maintainer's guide for a broken Store.
