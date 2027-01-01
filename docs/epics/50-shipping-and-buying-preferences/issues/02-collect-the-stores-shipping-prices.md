# 02: Collect the Stores' shipping prices

**Type:** research

**What to build:** The shipping rules of Plaadimees, Terminal and jpc for Estonia, written in each Store's notes with their source and date, so that 03 can enter them. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] For each Store: every Delivery method with its price, the amount from which it is free, the price per kg if any, and the delivery time.
- [ ] The Stores' public pages are read first, within their `robots.txt`. No account is made and no order is placed.
- [ ] What only the checkout shows is asked of the user in one message, with a list of what to read off for each Store.
- [ ] For jpc, the user is asked what its cart shows for one LP to Estonia, to settle the table against the banner.
- [ ] For each Store, what it does with an order that has a pre-order in it is found in its terms, or noted as unknown, which counts as waiting.
- [ ] What could not be found out is marked as unknown, never guessed.
