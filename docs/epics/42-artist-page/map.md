# 42: Artist page — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The design round (01) can be held together with [41/01](../41-album-wishes-and-direct-wishlist/issues/01-choose-the-wish-popover-hints-and-confirmation.md) when both epics are open.
- 02 needs no design, so it can be built while 01 is open.
- [01](./issues/01-choose-the-artist-page-layout.md): Album-page top card for the Artist, description cut at 4 lines, 10px credits; outlined discography with filled Album cards in 3 columns
- [02](./issues/02-store-the-artist-and-discography.md): one row per Artist, written with the last page of a load; every load has its own ID, so visits never mix; updated unseen after 7 days
- [05](./issues/05-say-something-readable-when-the-eligibility-check-times-out.md): one sentence for every failed eligibility check; no request of the Artist page shows the browser's own message
- [03](./issues/03-put-the-artist-and-discography-in-cards.md): two cards as in 01; the loading card has no Skeleton for the description until 04 adds it
- [06](./issues/06-remember-that-an-artist-has-no-image.md): that there is no image is stored, and looked for again only on an update or refresh; an unreadable answer is a failure, never "no image"
- [08](./issues/08-stop-the-albums-from-moving-up-when-they-replace-their-skeletons.md): Album card Skeletons stand 16px below the filter and sort, as the Albums do
- [04](./issues/04-show-an-artist-description.md): English Wikipedia introduction found through Wikidata, stored with the Artist; its Skeleton stands for at most 3 seconds, and a failure says nothing
- Review of the epic: six findings were fixed, and the Answers of [02](./issues/02-store-the-artist-and-discography.md), [04](./issues/04-show-an-artist-description.md) and [06](./issues/06-remember-that-an-artist-has-no-image.md) describe them. A discography that changed during its load or is older than the stored one is not stored; an unreadable or oversized answer is never "no image" or "no description"; visits share a description lookup; a found image keeps the focus. That an update starts from the first page at every visit stays, as the spec allows it

## Issue order

| Ticket                                                                                                                                                  | Blocked by | Status   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Choose the Artist page layout](./issues/01-choose-the-artist-page-layout.md)                                                                       | None       | resolved |
| [02: Store the Artist and discography](./issues/02-store-the-artist-and-discography.md)                                                                 | None       | resolved |
| [03: Put the Artist and discography in cards](./issues/03-put-the-artist-and-discography-in-cards.md)                                                   | 01, 02     | resolved |
| [04: Show an Artist description](./issues/04-show-an-artist-description.md)                                                                             | 01, 02, 03 | resolved |
| [05: Say something readable when the eligibility check times out](./issues/05-say-something-readable-when-the-eligibility-check-times-out.md)           | None       | resolved |
| [06: Remember that an Artist has no image](./issues/06-remember-that-an-artist-has-no-image.md)                                                         | None       | resolved |
| [07: Say something readable when a request fails on the other pages](./issues/07-say-something-readable-when-a-request-fails-on-the-other-pages.md)     | None       | resolved |
| [08: Stop the Albums from moving up when they replace their Skeletons](./issues/08-stop-the-albums-from-moving-up-when-they-replace-their-skeletons.md) | None       | resolved |
