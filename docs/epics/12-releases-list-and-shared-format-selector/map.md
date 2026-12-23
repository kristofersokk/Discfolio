# 12: Releases list and shared format selector — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The shared selector and the UI review rule land first, so the prototypes and
  every later ticket follow the rule.
- The list redesign restyles the list and each Release item only; item
  contents stay as epics 10 and 11 built them (user decision, 2026-12-22).
- No nested thin borders: no bordered item inside a bordered container (user
  decision, 2026-12-22).
- The shared Format selector has a segmented look (Releases list) and a pills
  look in a shaded borderless panel (Library and Wishlist), chosen by the user
  from three prototypes; see [01's Answer](./issues/01-share-the-format-selector-with-library-and-wishlist.md#answer).
- Every UI change is reviewed in demo mode at desktop and mobile widths with
  screenshots, per the conventions' UI review rule (from 01).
- Ticket 02 runs design rounds with the user until they have no further
  suggestions, per the visual design rule in the conventions.
- The Releases list design came from six rounds: borderless tinted
  Edition panels with sticky headers, divided rows, C2b on desktop and a
  big-cover phone layout. It also has year-first dates, no Edition chip in
  grouped rows, and a badge that is hidden when it repeats the Edition name.
  See [02's Answer](./issues/02-prototype-releases-list-variants.md#answer).
- The grouped list is built with collapsible Edition regions whose sticky
  headers are disclosure buttons. Its grouping, date and badge rules live in
  `src/library/release-groups.ts`; see
  [03's Answer](./issues/03-build-the-grouped-releases-list.md#answer).
- Release rows act on the exact Release (A2, from five rounds): on desktop,
  always-visible "Library" and "Wishlist" buttons, green or gold when on;
  on phones, display-only title icons and Add or Remove items in the ⋯ menu.
  Adding is one click; removing Copies is always a step in the collection
  dialog. See [04's Answer](./issues/04-act-on-releases-from-their-rows.md#answer).
- The Library (records) and Wishlist (heart) icons are the shared `LibraryIcon`
  and `WishlistIcon`; disc icons remain only for physical discs. See
  [07's Answer](./issues/07-share-the-library-and-wishlist-icons.md#answer).
- Adding an exact Release to the Library removes its exact wish in the same
  save; a wish for the whole Edition is kept (user decision, 2026-12-23). See
  [08's Answer](./issues/08-adding-a-release-to-the-library-removes-its-wish.md#answer).
- Review fixes (branch `epic-12/review-fixes`): an owned Release cannot be
  wished for (user decision, 2026-12-23); rows change one exact Release on
  the server, so a stale view never deletes Copies; on buttons are named for
  the dialog they open; both icons are filled when on and outlined when off
  (records redrawn as three sleeves, a rounder heart; user choice A from two
  prototypes); colours are theme
  tokens; focused rows clear the measured sticky header; one CSS phone
  breakpoint; and `ReleaseRow` is its own component.

## Issue order

| Ticket                                                                                                                                                   | Blocked by | Status       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Share the format selector with the Library and Wishlist, and require UI review](./issues/01-share-the-format-selector-with-library-and-wishlist.md) | None       | resolved     |
| [02: Prototype Releases list variants for the user to choose from](./issues/02-prototype-releases-list-variants.md)                                      | 01         | resolved     |
| [03: Build the Releases list grouped by Edition](./issues/03-build-the-grouped-releases-list.md)                                                         | 02         | resolved     |
| [04: Act on Releases from their rows](./issues/04-act-on-releases-from-their-rows.md)                                                                    | 03         | resolved     |
| [05: Remove nested thin borders elsewhere in the app](./issues/05-remove-nested-thin-borders-elsewhere.md)                                               | None       | needs-triage |
| [06: Show which Releases the collector moved](./issues/06-show-which-releases-the-collector-moved.md)                                                    | 02         | needs-triage |
| [07: Share the Library and Wishlist icons](./issues/07-share-the-library-and-wishlist-icons.md)                                                          | 04         | resolved     |
| [08: Adding a Release to the Library removes its wish](./issues/08-adding-a-release-to-the-library-removes-its-wish.md)                                  | 04         | resolved     |
