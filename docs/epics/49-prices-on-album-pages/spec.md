# 49: Prices on Album pages

Status: ready-for-agent

## Problem Statement

[Epic 48](../48-stores-and-offers/spec.md) can find Offers, but a collector who looks at an Album still has to visit each Store to see what it costs and whether it can be had.

## Solution

Every Album page, saved or not, has a Prices section with the Offers of all Stores that are turned on. Each Edition shows its lowest price for vinyl and for CD. Stored prices appear at once, with their age, while newer ones load. Settings lists the Stores, where each can be turned off and a broken one is marked.

## User Stories

1. As a collector, I want to see an Album's Offers on its page, so that I can compare Stores in one place.
2. As a collector, I want that for Albums I have not saved too.
3. As a collector, I want price, Format, Availability and Store in each row, so that I can choose.
4. As a collector, I want to open an Offer at its Store, so that I can buy it.
5. As a collector, I want each Edition's lowest price per Format, so that I see what a deluxe Edition costs beside the standard one.
6. As a collector, I want the lowest price to be one I can really get, so that a sold out Offer does not mislead me.
7. As a collector, I want to see which Offers are confirmed and which might match.
8. As a collector, I want to accept or reject a match, and to take that back.
9. As a collector, I want to see how old a price is, and that newer ones are loading.
10. As a collector, I want to refresh the prices myself.
11. As a collector, I want the Stores' answers as they arrive, so that a slow Store does not hold up the rest.
12. As a collector, I want to know when a Store sells nothing of the Album, is broken or refuses, so that I do not take a gap for an answer.
13. As a collector, I want links to search the Stores that cannot be read.
14. As a collector, I want to turn off Stores I never use.
15. As a maintainer, I want a broken Store marked where I see it, so that I know to run the guide.
16. As a collector without a connection, I want the stored prices.
17. As a keyboard, screen reader or phone user, I want all of this too.

## Implementation Decisions

- **Formats:** Offers are shown for vinyl and CD, as far as they are in My formats. With neither, the section is not shown.
- **When:** opening the page starts the lookups that are not fresh, and Refresh starts all. Leaving it takes unsent ones out of the queue. The section waits for the Album's Releases only to confirm matches, not to show Offers.
- **Rows:** sorted by price, without shipping. Sold out Offers are folded away. A rejected match is not shown, but can be found again in the section.
- **Accepting** a match names the Release, or only the Edition, that the Offer is for. Rejecting says that the Offer is not for this Album.
- **Edition price:** per Format, the lowest price of the Offers confirmed for the Edition or accepted, without those that are sold out or of unknown Availability. If there is none, the lowest that might match is shown and marked as such. It might match an Edition when its name has the Edition's keyword, or when it has none and the Edition is the Standard edition.
- A set with vinyl and CD counts for both Formats, and is marked as a set.
- **Stores in Settings:** all on at first. Turning one off hides its Offers and stops its lookups, and keeps what is stored.
- Links to Stores open in a new tab and are plain links, without tracking or affiliate codes. They are the row's purpose, so they are not put in a three-dot menu like links to catalog services.

## Testing Decisions

- No new seams. What an Edition's lowest price is gets tested through the exported function that computes it, and the section and Settings in browser tests that hold the app's API answers.
- One app test goes through all layers against the stand-in for the Stores.

## Out of Scope

- Shipping and preferences ([50](../50-shipping-and-buying-preferences/spec.md)), and prices of the whole Wishlist ([51](../51-prices-page/spec.md)).
- Prices on cards in the Library, the Wishlist, Search and the Artist page.
- Price history and alerts.

## Further Notes

- Decided with the user in the grilling session of 2027-01-01.
- How an unconfirmed Offer is put with an Edition was not discussed. It is the planner's choice, and the design round shows it.
