# 04: Match Offers to Albums and Releases

**Type:** implementation

**What to build:** Given an Album with its Releases, a lookup gives only the Offers that are for that Album, each with the Release or Edition it is confirmed for, or that it might match. The command can take a stored Album. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A barcode that differs only by leading zeros confirms the Release.
- [ ] A barcode shared by several Releases confirms their Edition if they have the same one, and never one Release.
- [ ] Without a known barcode the Offer belongs to the Album and might match.
- [ ] "Animals (50th Anniversary Orange Vinyl) LP" and "Animals(2018 remix) LP" are for the Album Animals. "Greatest Hits II" is not for Greatest Hits, and neither another artist's Album of the same title nor a tribute matches.
- [ ] An item whose barcode is one of the Album's Releases is for that Album whatever its title. jpc calls the anniversary set of Animals "Animals 50 (180g)", which the title alone would leave out.
- [ ] Artist names match in capitals, without accents, with "The" left out, and with several Album artists.
- [ ] Self-titled Albums and titles in brackets match.
- [ ] Product pages are opened only for plausible items that lack a needed value. The number of requests for one Album is limited, and the command prints it.
- [ ] A Release lookup falls back to the Album's text when its barcode finds nothing, or when it has none.
