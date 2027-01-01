# 05: Keep Offers and refresh old ones

**Type:** implementation

**What to build:** Offers and finished lookups are stored. Asking for an Album's or a Release's Offers gives the stored ones at once, with their age, and looks up again what is older than 7 days. See the [spec](../spec.md).

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] A fresh lookup makes no request, also when it found nothing. An old one gives its Offers at once and is refreshed.
- [ ] A forced refresh looks up fresh ones too.
- [ ] A failed lookup keeps the earlier Offers and is not repeated by itself within an hour. A forced one is.
- [ ] An Offer that a finished lookup no longer has is no longer given. An incomplete lookup removes nothing.
- [ ] Two requests for the same lookup share one run. Each Store has its own queue, what the collector looks at goes first, and a lookup nobody waits for leaves the queue unless it was sent.
- [ ] After a restart only the lookups that had not finished are repeated.
- [ ] A decision to accept or reject a match is stored apart from the Offer, survives refreshes and the Offer's absence, and can be taken back.
- [ ] Offers follow their Release when Editions are derived again.
- [ ] No write waits for the network. Prices are stored as whole cents with their currency.
