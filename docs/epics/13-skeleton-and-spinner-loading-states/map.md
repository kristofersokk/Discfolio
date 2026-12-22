# 13: Skeleton and spinner loading states — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The components, pending buttons and convention land first; the three
  skeleton tickets touch separate pages and can run in parallel.
- Only loading states that remain after epics 08 and 11 are converted.

## Issue order

| Ticket                                                                                                                                                          | Blocked by | Status          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Skeleton and Spinner components, and pending buttons](./issues/01-skeleton-spinner-and-pending-buttons.md)                                                 | None       | claimed         |
| [02: Skeletons for the Library, Wishlist, navigation counts, album hero and artwork](./issues/02-skeletons-for-collection-navigation-album-hero-and-artwork.md) | 01         | ready-for-agent |
| [03: Skeletons for the Releases list, Editions area and Release picker](./issues/03-skeletons-for-releases-list-editions-and-release-picker.md)                 | 01         | ready-for-agent |
| [04: Skeletons for the discography and search results](./issues/04-skeletons-for-discography-and-search-results.md)                                             | 01         | ready-for-agent |
