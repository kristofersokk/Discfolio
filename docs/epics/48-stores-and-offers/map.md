# 48: Stores and Offers — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 01 builds the engine on one Store, and 02 and 03 each add a kind of answer with the Store that needs it.

## Issue order

| Ticket                                                                                                                  | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Read Plaadimees from a definition](./issues/01-read-plaadimees-from-a-definition.md)                               | None       | ready-for-agent |
| [02: Read Terminal's JSON answers](./issues/02-read-terminals-json-answers.md)                                          | 01         | ready-for-agent |
| [03: Read jpc's embedded product data](./issues/03-read-jpcs-embedded-product-data.md)                                  | 01         | ready-for-agent |
| [04: Match Offers to Albums and Releases](./issues/04-match-offers-to-albums-and-releases.md)                           | 01         | ready-for-agent |
| [05: Keep Offers and refresh old ones](./issues/05-keep-offers-and-refresh-old-ones.md)                                 | 04         | ready-for-agent |
| [06: Tell a broken Store from a refusing one](./issues/06-tell-a-broken-store-from-a-refusing-one.md)                   | 05         | ready-for-agent |
| [07: Write the guide for adding and repairing a Store](./issues/07-write-the-guide-for-adding-and-repairing-a-store.md) | 02, 03, 06 | ready-for-agent |
