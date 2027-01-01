# 48: Stores and Offers

Status: ready-for-agent

## Problem Statement

Discfolio cannot look up what an Album costs. Most Stores have no public API, each website differs, and websites change, so a lookup written once stops working.

## Solution

Each Store is described by one data file without code. A shared engine reads it, searches the Store politely, and turns the answer into Offers, which are matched to Releases and kept for weeks. A guide for coding agents covers adding a Store and repairing a broken one by the same steps. This epic has no pages: a command shows its results, and [epic 49](../49-prices-on-album-pages/spec.md) shows them in the app.

## User Stories

1. As a collector, I want Offers from Plaadimees, Terminal and jpc, so that I can compare the Stores I might buy from.
2. As a collector, I want to search a Store by an Album's artist and title, so that I find what it sells in any Edition.
3. As a collector, I want a Release looked up by its barcode, so that I find exactly that one.
4. As a collector, I want to know when a Release is confirmed and when it only might match, so that I do not buy the wrong one.
5. As a collector, I want to accept or reject a match once and have it remembered.
6. As a collector, I want the Availability with the price, so that I know whether I can get it.
7. As a collector, I want stored Offers shown while newer ones load, so that I never wait for a page I have seen.
8. As a collector, I want prices that are at most a week old when I look, without asking for them.
9. As a collector, I want a stopped run to go on where it was, so that a restart wastes nothing.
10. As a Store, I want few, slow requests that say who sends them, so that Discfolio is no burden.
11. As a collector, I want to tell "not sold here" from "this Store's website changed" and from "this Store refuses us".
12. As a maintainer, I want to add a Store by writing one file, so that it takes no new code.
13. As a maintainer, I want to try a definition from the command line, so that I see at once what it reads.
14. As a maintainer, I want saved sample pages in the tests, so that I know whether the file or the website is at fault.
15. As a maintainer, I want notes on each Store, so that the next repair starts from what is known.
16. As a collector, I want a link to the search of a Store that cannot be read, so that I can look there myself.

## Implementation Decisions

- [ADR 0006](../../adr/0006-stores-as-declarative-definitions.md) records why Stores are data files and why blocked Stores are not read. The [glossary](../../glossary.md) defines Store, Offer and Availability.
- **Definition:** a YAML file checked by a schema. It names the Store, its country and currency, a link template for its search, and, unless it is link-only, its text and barcode requests. A request has a method, a URL and an optional JSON body with places for the query and the page, each escaped for where it stands. An answer is HTML or JSON.
- **Reading:** a definition says where the items are and how each value is read, by CSS selector, JSON path or embedded product data, followed by text rules: a pattern, a table of values, a number format, a date format. A value may come from the product page instead, which costs another request. A search that lands on the product page itself is read as one item.
- **Limits:** the engine only requests the definition's own hosts, also after redirects. Each answer has a limit for time and size.
- **Offers:** new items on vinyl or CD, priced in euros. Used items and other media are left out. A set of several media has all its Formats. An item whose Format cannot be read is left out and counted in the command's output. The price is stored with its currency.
- **Availability:** each Store's wording maps to one of the five states. Wording that the definition does not know gives Unknown, never In stock. The date of a pre-order and the Store's estimate of when it can send are stored beside it.
- **Lookups:** one for an Album, by artist and title, and one for a Release, by barcode and then, if that finds nothing, by the Album's text. Product pages are opened only for plausible items, and only when something needed is missing.
- **Barcodes** are compared as numbers without leading zeros. Text counts as a barcode only when its check digit is right.
- **Matching an Album:** the artist must match, and the title once words that describe the pressing, Format or year are removed. Other extra words make it another Album.
- **Matching a Release:** only a barcode confirms one. When several Releases of the Album share the barcode, their Edition is confirmed if they share it, and the Release only might match. Everything else might match.
- The collector's decision on a match is stored apart from what the Store sent, as [ADR 0002](../../adr/0002-separate-catalog-values-from-collector-corrections.md) does for catalog values. It survives a refresh and wins over the barcode.
- **Freshness:** a finished lookup is fresh for 7 days, also one that found nothing. An older one is still used, with its age. A failed one keeps the earlier Offers, and is not repeated by itself within an hour. An Offer that a finished lookup no longer has is no longer shown.
- **Pace:** one request at a time per Store, two seconds apart across the whole process, with a `User-Agent` of Discfolio and its version. Different Stores run side by side. What the collector is looking at goes before a run over the Wishlist, and a lookup nobody waits for any more leaves the queue.
- **Trouble:** a Store that answers 403, 429 or a challenge is refusing: requests to it stop, for the time it names or for an hour. When a lookup finds nothing or misses needed values, the Store's known product is looked up, at most once a day. If that cannot be read either, the Store is broken.
- **Stores:** Plaadimees (HTML), Terminal (JSON from its GraphQL API) and jpc (HTML with embedded product data). Muziker and hhv are link-only.
- The demo and the tests use a local stand-in for the Stores, as they do for MusicBrainz, and never the real ones.

## Testing Decisions

- Two seams. The engine is tested through the function that takes a definition and a lookup and returns Offers, against a local server that answers with saved sample pages. Storing, freshness and matching are tested through the exported Offer functions with a test database.
- Each Store's tests use its own definition and samples, so a repair starts by replacing the samples and watching them fail.
- Samples are cut down to the parts the definition reads, without descriptions, pictures or personal data, because the repository is public.

## Out of Scope

- Pages in the app ([49](../49-prices-on-album-pages/spec.md)) and shipping ([50](../50-shipping-and-buying-preferences/spec.md)).
- Used items, marketplaces, currencies other than the euro, and accounts at a Store.
- Matching by catalog number: none of the three Stores was seen to give one.
- FlareSolverr, Byparr and background jobs, which stay in the [ideas](../../ideas.md).
- Editing definitions in the app.

## Further Notes

Decided with the user in the grilling session of 2027-01-01. The Stores were checked that day with a few plain requests:

- **Plaadimees:** `robots.txt` allows everything. `/et/search?q=<text or barcode>&page=1` gives name, price and link. The barcode and the delivery time, are only on the product page. There is no stock field: of five products, three said "1 - 3 tööpäeva" (working days), one "5-30 tööpäeva" and one "Ettetellimine. Plaat ilmub: 22.01.2027" (a pre-order). That the first means In stock and the second Order-in is a reading of the wording, not confirmed.
- **Terminal:** `robots.txt` disallows only filtered listings. `POST /graphql` with `products(search: …)` gives name, price, `stock_status` (`IN_STOCK`, `ORDER`) and `delivery_time_label`, such as "2-3". The unit of that label is unverified. All 42 SKUs seen were valid barcodes, and a search by barcode found its item.
- **jpc:** `robots.txt` does not disallow `/s/<text or barcode>` or product pages. A barcode search redirects to the product, whose embedded data has barcode, price, condition and availability. Text results give medium and availability.
- **Muziker:** answers with a Cloudflare challenge, and its `robots.txt` disallows search and product pages.
- **hhv:** reset every connection.
- Terms of use were not read, and whether the Stores accept Discfolio's own `User-Agent` is unverified.
