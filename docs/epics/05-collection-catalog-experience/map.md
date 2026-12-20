# 05: Improve collection browsing and catalog inspection — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope and preserves existing collection,
  Edition, Release, offline, and source-identity behavior.
- Tickets 01–08 are independent vertical slices. Ticket 09 builds on field-level
  provenance; tickets 10 and 11 extend Discogs collection persistence and safe
  cross-source reconciliation. Ticket 12 requires Release browsing and detail
  support from ticket 04.
- Ticket 03 is resolved in commits `e9a0f0e`, `52903b6`, and `b035fde`; Library
  and Wishlist support Format/text filters, title/Artist/date sorting, and durable
  entry dates.
- Ticket 08 is resolved in commits `92d5ace` and `a6cc161`; provider-neutral
  metadata updates support Discogs values while ticket 09 owns Discogs discovery.
- Ticket 05 is resolved in commit `40a94f8`; Album and Edition actions use
  contextual menus, with associated Release links limited to certain matches.
- Ticket 07 is resolved in commits `407ee0e` through `053d8f2`; operation
  feedback and dialogs now provide accessible status, validation, recovery,
  and focus behavior.
- Ticket status and blockers are authoritative; start with the first unblocked,
  unclaimed ticket in issue order.
- Update directly affected project documentation, including conflicting
  roadmap guidance, as part of the relevant implementation ticket.
- [Ticket 02](./issues/02-restore-dependable-artist-discography-browsing.md#answer)
  restores dependable Artist browsing and incomplete-page recovery in commits
  `27506fd` and `6d14ecb`.
- Ticket 06 is resolved; see its [answer](./issues/06-preserve-artwork-through-navigation-and-motion.md#answer)
  and the [artwork implementation](../../../src/app/album-artwork.tsx).
- Ticket 04 is resolved in commit `113085f`; the Release list is bounded at
  approximately 24rem for desktop and mobile layouts.
- Epic 06 tickets 06–08 supersede the corresponding Discogs discovery,
  Discogs-only collection, and reconciliation scope in tickets 09–11. Those
  tickets are resolved as superseded; Epic 06 ticket 06 remains blocked by its
  terms and Release-access gate (ticket 10).
- Ticket 12 is `wontfix`: image-based vinyl-color inference has been abandoned.
  Preserve source-provided descriptions as attributed text; do not derive
  color from images.

## Issue order

| Ticket                                                                                                              | Blocked by | Status   |
| ------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Unify Album and Artist search](./issues/01-unify-album-and-artist-search.md)                                   | None       | resolved |
| [02: Restore dependable Artist discography browsing](./issues/02-restore-dependable-artist-discography-browsing.md) | None       | resolved |
| [03: Filter and sort the Library and Wishlist](./issues/03-filter-and-sort-library-and-wishlist.md)                 | None       | resolved |
| [04: Make Release browsing scannable and accurate](./issues/04-make-release-browsing-scannable-and-accurate.md)     | None       | resolved |
| [05: Streamline Album and Edition actions](./issues/05-streamline-album-and-edition-actions.md)                     | None       | resolved |
| [06: Preserve artwork through navigation and motion](./issues/06-preserve-artwork-through-navigation-and-motion.md) | None       | resolved |
| [07: Improve operation feedback and dialogs](./issues/07-improve-operation-feedback-and-dialogs.md)                 | None       | resolved |
| [08: Preserve metadata provenance through refreshes](./issues/08-preserve-metadata-provenance-through-refreshes.md) | None       | resolved |
| [09: Discover Discogs Releases safely](./issues/09-discover-discogs-releases-safely.md)                             | 08         | resolved |
| [10: Save Discogs-only Releases to a collection](./issues/10-save-discogs-only-releases-to-a-collection.md)         | 09         | resolved |
| [11: Resolve cross-source duplicates safely](./issues/11-resolve-cross-source-duplicates-safely.md)                 | 10         | resolved |
| [12: Do not infer vinyl color from images](./issues/12-infer-vinyl-color-locally-and-conservatively.md)             | 04         | wontfix  |
