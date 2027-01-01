# 02: List the Offers for the Wishlist

**Type:** implementation

**What to build:** A Prices page that lists the stored Offers for every wish, and says which wishes have none or are not searched. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] One exported function says for an Offer and a wish whether it satisfies it, might, or does not. Tests cover each kind of wish with a confirmed, an accepted, an unconfirmed and a rejected Offer, named Formats, any Format, and a set of vinyl and CD.
- [ ] Sold out Offers satisfy nothing. An Offer of unknown Availability is listed, but satisfies nothing.
- [ ] Each row says which wish it is for, and leads to the Album and to the Offer at its Store.
- [ ] Shipping, preferences, My formats and Stores that are off apply as on Album pages.
- [ ] On a phone the rows are cards and nothing scrolls sideways. On wider screens it is a real table with headers.
- [ ] The demo has a Wishlist with the cases of 01, linked from `/demo`. The user guide describes the page.
