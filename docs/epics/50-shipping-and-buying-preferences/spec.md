# 50: Shipping and buying preferences

Status: ready-for-agent

## Problem Statement

- A price without shipping misleads: a cheap record from Germany may cost more than a dearer one from a Store nearby.
- The lowest price is not always the best. A collector may prefer a limited pressing, a deluxe Edition or a gatefold, and gladly pay a little more for it.

## Solution

The collector sets their country and the delivery methods they accept, and every Offer shows what shipping would cost. They also say what they prefer: Special releases, Editions other than the standard one, and Packaging, each with how much more it is worth to them. Offers that fit are marked and sorted higher. None is hidden.

## User Stories

1. As a collector, I want to set my country, so that shipping is worked out for where I live.
2. As a collector who has not set it, I want prices without shipping and a hint, so that I am not shown a wrong total.
3. As a collector, I want to choose which delivery methods I accept, so that totals use those.
4. As a collector, I want to see shipping beside each Offer, so that I can compare what I would really pay.
5. As a collector, I want to know from what amount shipping is free, so that I can decide to add something.
6. As a collector, I want to know when a Store does not deliver to my country.
7. As a collector, I want to see how old the shipping prices are, because someone typed them in.
8. As a collector, I want to prefer Special releases, and say how much more I would pay.
9. As a collector, I want to prefer Editions other than the standard one, in the same way.
10. As a collector, I want to prefer a Packaging for each Format, such as a gatefold for vinyl and any for CD.
11. As a collector, I want to see why an Offer is ranked higher, so that I trust the order.
12. As a collector, I want to sort by the plain price too.
13. As a collector, I want Offers I do not prefer to stay visible.
14. As a maintainer, I want shipping rules in the Store's file, so that a change of price is an edit of one file.

## Implementation Decisions

- The [glossary](../../glossary.md) defines Delivery method and Special release.
- **Shipping rules** are part of a Store's definition: for each country its Delivery methods, each with prices by the order's total, an optional amount from which it is free, an optional price per kg, and a delivery time in days. The rules have the date they were last checked. A country without a rule means that the Store does not deliver there, or that it is not known, and the definition says which.
- **Mixed orders:** a definition also says what the Store does with an order that has a pre-order in it: it waits until all is there, which is the default, it sends the rest later for free, or it does not accept one. [Epic 52](../52-shopping-list/spec.md) uses it.
- **Weight:** 100 g for each CD and 280 g for each vinyl record, which are jpc's own averages. The number of Discs comes from the confirmed Release, else from the Offer's name, else it is one. The price per kg applies in proportion.
- **Shipping of an Offer** is that of an order with only this item, by the cheapest Delivery method the collector accepts. A store pickup costs nothing, and is used only if it is accepted explicitly, because it depends on where the collector is.
- **Defaults:** no country; any Delivery method except pickup; no preference for Special releases or Editions; any Packaging.
- **Worth:** a preference that is turned on has an amount, 5 euros at first. Amounts add up when an Offer fits several.
- **Order:** the default sorts by price less these amounts. Shipping is shown but does not change the order, because it is shared in an order of several items. Lowest prices on Editions stay plain prices.
- **Special releases** are recognised by words such as limited, numbered, a colour, picture disc or box set, in the confirmed Release's Disambiguation and Packaging or in the Offer's name, in the languages the Stores use. "Black" is not a colour here. MusicBrainz has no field for it, so some are missed.
- **Packaging** comes from the confirmed Release, else from the Offer's name. An unknown one does not fit a preference.

## Testing Decisions

- No new seams. Shipping of an order and the recognition of preferences are tested through exported functions, with the real definitions' rules and with names seen at the Stores. Settings and rows are tested in browser tests that hold the app's API answers.

## Out of Scope

- Customs and tax from outside the EU, since all three Stores are inside it.
- Coupons, membership prices, and real weights.
- Reading shipping prices automatically.
- The pre-order preference, which comes with the Shopping list.
- Correcting by hand whether a Release is a Special release.

## Further Notes

- Decided with the user in the grilling session of 2027-01-01.
- jpc's [shipping table](https://www.jpc.de/jpcng/home/static/-/page/porto.html), read that day, has 5.00 euros plus 3.50 per kg for Estonia, while a banner on its pages says "shipping only 5 Euro". Its help pages say that what it has to restock is sent later free of charge; pre-orders are not named there.
- Plaadimees and Terminal: no shipping prices were found outside the checkout.
