# 01: Read Plaadimees from a definition

**Type:** implementation

**What to build:** A command that takes a Store and an artist with a title, or a barcode, and prints the Offers it finds, read by the engine from Plaadimees's data file. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The definition is checked by a schema, and a wrong one is refused with the file, the field and the reason.
- [ ] Name, link, price, Format, barcode, Availability, pre-order date and delivery estimate are read from the search and product pages with selectors and text rules only. Nothing in the engine names a Store.
- [ ] "32,00 €" is read as 32 euros, and "22.01.2027" as a date. Unknown delivery wording gives Unknown.
- [ ] "LP", "2LP" and "CD" in names give the Format. Other media, and items without a readable Format, are left out and counted.
- [ ] The meaning of "1 - 3 tööpäeva" and "5-30 tööpäeva" is checked against the Store's own words, or stays marked as unconfirmed in its notes.
- [ ] Queries are escaped. A search of several pages stops at a limit that the definition sets.
- [ ] Requests go only to the definition's hosts, also after a redirect, one at a time and two seconds apart, and end at a limit of time and size.
- [ ] Requests name Discfolio and its version. That Plaadimees answers them is checked once against the real Store.
- [ ] Definitions are found in development, in the standalone build and in the Docker image.
- [ ] Tests run against a local server with cut-down sample pages, never the real Store.
