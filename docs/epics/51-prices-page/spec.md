# 51: Prices page

Status: ready-for-agent

## Problem Statement

Album pages show what one Album costs. A collector with fifty wishes would have to open fifty pages to see which of them can be had, and for how much.

## Solution

A Prices page in the navigation lists the Offers for the whole Wishlist in one table, with filters for Format, Store, Availability and match. Opening it looks up what is old, shows each answer as it arrives, and goes on where it was after a stop.

## User Stories

1. As a collector, I want all Offers for my wishes in one table, so that I see what I can buy.
2. As a collector, I want to see which wish an Offer satisfies, so that a wish for one Release is not answered by another.
3. As a collector, I want wishes without any Offer listed too, so that I know they were looked for.
4. As a collector, I want to know which wishes were not looked for, because they name only Formats that are not searched.
5. As a collector, I want to filter by Format, Store, Availability and text.
6. As a collector, I want sold out Offers hidden at first, and a filter that brings them back.
7. As a collector, I want to see only confirmed Offers when I want to be sure.
8. As a collector, I want to sort by price, by Album, by Artist and by what fits my preferences.
9. As a collector, I want to keep the filters in the address, so that I can return to the same view.
10. As a collector, I want stored Offers at once, and newer ones as they arrive.
11. As a collector, I want to see how far a long run is, and to be able to stop it.
12. As a collector, I want the run to go on after a restart without repeating what is done.
13. As a collector, I want to open the Album or the Offer from a row.
14. As a phone user, I want the same information without scrolling sideways.

## Implementation Decisions

- **What satisfies a wish:** an Offer that can be had, in one of the wish's Formats, or in any of My formats if it names none. For a wish for a Release the Offer is confirmed for that Release, for an Edition it is confirmed for the Edition or one of its Releases, and for an Album any Offer for the Album does. An Offer that the collector accepted counts as confirmed. One that only might match is listed with the wish and marked. One exported function decides this, and the [Shopping list](../52-shopping-list/spec.md) uses it too.
- One item satisfies a wish, also when the wish names several Formats.
- **Not searched:** a wish is not looked up when its Formats leave neither vinyl nor CD among My formats. The page says so.
- **Lookups:** wishes of one Album share its lookup. Opening the page starts those that are not fresh, Refresh starts all, and leaving the page lets those go on that were started. What an Album page asks for goes first.
- **Progress** is shown as the number of wishes done. Stop takes the rest out of the queue.
- Filters, sorting and their place in the address work as on the Wishlist page. My formats, Stores that are off, shipping and preferences apply as on Album pages.
- On a phone, each row becomes a card.

## Testing Decisions

- No new seams. What satisfies a wish is tested through the exported function with a test database, and the page in browser tests that hold the app's API answers.
- One test measures the page with 200 wishes and 10 Offers each, so that filtering stays instant.

## Out of Scope

- Updating prices without a visit, which needs the background jobs in the [ideas](../../ideas.md).
- Prices of the Library, price history and alerts.
- Choosing what to buy, which is the [Shopping list](../52-shopping-list/spec.md).

## Further Notes

- Decided with the user in the grilling session of 2027-01-01.
- At two seconds between requests, 50 wishes at three Stores take a few minutes at first, more where product pages have to be opened.
