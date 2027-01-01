# 04: Prefer Special releases, Editions and Packaging

**Type:** implementation

**What to build:** The collector sets what they prefer and how much more it is worth, and Offers that fit are marked and sorted higher. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Each preference can be turned on with an amount, 5 euros at first. Packaging is set for each of vinyl and CD, as far as they are in My formats.
- [ ] Offers sort by price less the amounts that fit. The collector can sort by plain price instead.
- [ ] An Offer says which preferences it fits, in words.
- [ ] No Offer is hidden by a preference, and lowest prices on Editions do not change.
- [ ] Special releases are recognised in names seen at the three Stores, such as "Orange Vinyl", "San Tropez Marbled Orange Vinyl", "roheline vinüül" and "(Limited Box Set)". "Black vinyl", "Limited" in an artist's name such as Public Image Limited, and a colour in an Album's title do not count.
- [ ] An Edition other than the standard one is recognised by the confirmed Edition, else by a keyword in the name.
- [ ] Without any preference the order is that of the plain price.
