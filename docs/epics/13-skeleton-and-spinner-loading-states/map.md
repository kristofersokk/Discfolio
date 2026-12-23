# 13: Skeleton and spinner loading states — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The components, pending buttons and convention land first; the three
  skeleton tickets touch separate pages and can run in parallel.
- Only loading states that remain after epics 08 and 11 are converted.
- [01](./issues/01-skeleton-spinner-and-pending-buttons.md#answer): the
  Spinner is three bouncing dots and the Skeleton an opacity pulse, chosen by
  the user. `Button` `pending` keeps the label and width. A Retry that brings
  back its loading region needs no Spinner. 02–04 use `Skeleton` from
  `src/components/ui/skeleton.tsx`.
- [02](./issues/02-skeletons-for-collection-navigation-album-hero-and-artwork.md#answer):
  loading regions are `aria-busy` with a visually hidden status; the
  collection filter bar is not skeletoned (epic 12 restyles it); decorative
  album artwork is `aria-busy` but has no status, to avoid one announcement
  per card.
- [05](./issues/05-guard-double-presses-and-use-pending-buttons-widely.md#answer):
  a pending `Button` ignores a second press until it has rendered. Text
  buttons that start an asynchronous action use `pending` by default; the
  exceptions are in the conventions.
- [04](./issues/04-skeletons-for-discography-and-search-results.md#answer):
  result card skeletons live in `src/app/browse-card-skeleton.tsx`, outside
  the animated results list; loading status text is hidden but announced,
  with a Skeleton line in its place.
- Review fixes (branch `epic-13/review-fixes`): skeletons sit where loaded
  content goes (picker rows inside the format panel), Release row skeletons
  match the real buttons on desktop and the ⋯ menu on phones, the phone
  picker no longer overflows, and all ticket screenshots live in the epic
  folder.

## Issue order

| Ticket                                                                                                                                                          | Blocked by | Status   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Skeleton and Spinner components, and pending buttons](./issues/01-skeleton-spinner-and-pending-buttons.md)                                                 | None       | resolved |
| [02: Skeletons for the Library, Wishlist, navigation counts, album hero and artwork](./issues/02-skeletons-for-collection-navigation-album-hero-and-artwork.md) | 01         | resolved |
| [03: Skeletons for the Releases list, Editions area and Release picker](./issues/03-skeletons-for-releases-list-editions-and-release-picker.md)                 | 01         | resolved |
| [04: Skeletons for the discography and search results](./issues/04-skeletons-for-discography-and-search-results.md)                                             | 01         | resolved |
| [05: Guard double presses and use pending buttons widely](./issues/05-guard-double-presses-and-use-pending-buttons-widely.md)                                   | 01         | resolved |
