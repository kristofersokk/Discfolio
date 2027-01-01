# 04: Accept or reject a match

**Type:** implementation

**What to build:** On an Offer that might match, the collector says which Release or Edition it is, or that it is not this Album. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The choice offers the Album's Releases in the Offer's Format first, and the Edition alone for when the Release is not known.
- [ ] An accepted Offer counts as confirmed everywhere, and says that the collector confirmed it.
- [ ] A rejected one is gone from the rows and the lowest prices, and can be found and brought back in the section.
- [ ] A decision survives a refresh, and a wrong barcode match can be rejected too.
- [ ] When the chosen Release or Edition no longer exists, the Offer might match again.
- [ ] It works by keyboard and screen reader and at 390 wide, and gives the focus back.
