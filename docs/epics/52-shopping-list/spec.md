# 52: Shopping list

Status: ready-for-agent

## Problem Statement

The Prices page shows what each wish costs at each Store. Which Offers to buy together is still hard to see: shipping is shared within an order, free from some amount, and differs by Store, so the cheapest Offer for each wish is seldom the cheapest purchase.

## Solution

Discfolio works out up to four Buying plans for the wishes the collector chooses, and shows them side by side with total, number of Stores and arrival: Best value, Cheapest, Fewest stores and Fastest. The collector saves one as their Shopping list, checks its prices again, orders at the Stores themselves, and ticks off what is ordered and what arrived.

## User Stories

1. As a collector, I want to see what buying my whole Wishlist would cost, with shipping, so that I can decide.
2. As a collector, I want a plan by best value, which counts what my preferences are worth to me.
3. As a collector, I want the plan that costs the least money.
4. As a collector, I want the plan with the fewest Stores, so that I have fewer parcels and payments.
5. As a collector, I want the plan that gets me each item soonest.
6. As a collector, I want the plans side by side, so that I see what each choice costs me.
7. As a collector, I want equal plans shown once.
8. As a collector, I want to leave wishes out of the plans, so that I can buy a part of my Wishlist.
9. As a collector, I want to see what leaving out an item would save, so that I notice one that needs its own parcel.
10. As a collector, I want wishes that no Offer satisfies listed, so that nothing is missing in silence.
11. As a collector, I want one purchase to satisfy overlapping wishes, so that I do not buy an Album twice.
12. As a collector, I want to see each Store's orders with their items, shipping, and what is missing for free shipping.
13. As a collector, I want to leave out pre-orders, have them sent separately, or wait for them if that is cheaper.
14. As a collector, I want to limit how long items may wait for a pre-order.
15. As a collector, I want arrival as a range, and to know when it is not known.
16. As a collector, I want to save a plan and find it again.
17. As a collector, I want to check the saved prices before I buy, and see what changed.
18. As a collector, I want to mark items as ordered, so that later plans leave them out.
19. As a collector, I want to add an item to my Library when it arrives.
20. As a collector without a country set, I want to be asked for it, because there is no total without it.
21. As a keyboard, screen reader or phone user, I want all of this too.

## Implementation Decisions

- The [glossary](../../glossary.md) defines Order, Buying plan and Shopping list. What satisfies a wish is decided as on the [Prices page](../51-prices-page/spec.md). Offers that only might match are not used, and the page says how many wishes could be satisfied by accepting one.
- **Every plan** satisfies all chosen wishes that it can. An Offer that satisfies several counts for all of them. The plans differ in what they make smallest:
    - **Best value**, the default: money with shipping, less what the preferences are worth.
    - **Cheapest**: money with shipping.
    - **Fewest stores**: the number of Stores, then as Best value.
    - **Fastest**: the arrival of each item, added up, then as Best value. The last parcel alone is not the measure, because one slow item would make the others' speed irrelevant.
- **Leaving out an item** is shown with the money it saves, with the plan worked out again without it.
- **Orders:** In stock and Order-in items at a Store share one order. Each order pays its own shipping and has to reach the free amount by itself.
- **Pre-orders** have a preference with three choices:
    - _Leave out_: plans never use them.
    - _Send separately_, the default: nothing that is available waits for a pre-order. They share an order only where the Store sends the rest later for free. Otherwise a Store's pre-orders are one order of their own.
    - _Waiting is fine_: a plan may put them in one order with available items when that costs less, if nothing waits longer than a limit, 30 days at first.
- A Store that does not accept mixed orders always gets separate ones. The Fastest plan always separates pre-orders, and may split an order further, by release date or between In stock and Order-in.
- **Arrival** is a range from the Availability, the Store's estimate and the delivery time. Plans compare the later end. An unknown one counts as the slowest and is shown as unknown.
- The plans are exact for small Wishlists. For large ones they may be close instead, but they never cost more than buying everything at the best single Store or each item at its best Store, and they are ready within two seconds for 200 wishes and 10 Stores.
- Working out a plan makes no requests. It uses stored Offers, and says how old the oldest is.
- **Shopping list:** there is one. It keeps the items, prices and orders as they were when saved, so that later lookups do not change it unseen. Saving another plan replaces what is not ordered yet, after a confirmation.
- **Check prices** looks up the list's Offers that are older than 24 hours, and shows what became dearer, cheaper or unavailable. The collector then keeps the list or has it planned again.
- **Ordered** items stay on the list, and their wishes are left out of plans. An ordered item that arrived is added to the Library through the existing dialog, with its Release if it is confirmed. What happens to the wishes then is as [epic 41](../41-album-wishes-and-direct-wishlist/spec.md) has it.
- Discfolio never orders, pays or fills a Store's cart.

## Testing Decisions

- One new seam: a pure function that takes wishes, Offers, shipping rules and preferences, and returns the plans. On many small random cases its results are compared with trying every combination. Named cases cover the rules on shipping, pre-orders and overlapping wishes.
- The saved list is tested through exported functions with a test database, and the pages in browser tests that hold the app's API answers.

## Out of Scope

- A budget, and choosing wishes by importance.
- Several Shopping lists, and sharing one.
- Ordering at a Store, filling its cart, and following parcels.
- Recording what was paid for a Copy.

## Further Notes

Decided with the user in the grilling session of 2027-01-01.
