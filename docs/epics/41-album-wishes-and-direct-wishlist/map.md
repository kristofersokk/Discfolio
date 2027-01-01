# 41: Album wishes and a direct Wishlist — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The design round (01) can be held together with [42/01](../42-artist-page/issues/01-choose-the-artist-page-layout.md) when both epics are open.
- 02 and 03 change the same collection code, so 03 waits for 02.
- [01](./issues/01-choose-the-wish-popover-hints-and-confirmation.md): Popover B with chips, a count on the heart with a tooltip and the sentence in the popover, a gold "Any edition" chip with Formats below, one confirmation dialog with cover and list, and a toast that names the fulfilled wishes for 12 seconds.
- [02](./issues/02-confirm-in-discfolios-own-dialog.md): One shared `ConfirmationDialog` with the `useConfirmation` hook asks about removals and discarded edits, lists exactly what goes, and the browser's own dialogs are refused by `no-alert`.
- [03](./issues/03-wish-for-an-album.md): An Album wish has no Edition; the Album's heart (`WishHeart`) adds, changes and removes it in a popover and counts the wishes below, and the Wishlist lists it as "Any edition". Search shows its saved state since 06.
- [04](./issues/04-wish-for-editions-and-releases-from-their-hearts.md): Edition hearts open the Format popover for their own wish, Release hearts switch theirs in one press, and the collection dialog is the Library dialog only
- [05](./issues/05-offer-to-remove-a-fulfilled-wish.md): The toast of an added Copy names the wishes it fulfils for 12 seconds; the server removes only those that the Copy still fulfils, and F6 reaches the button
- [06](./issues/06-show-in-search-what-is-saved.md): Search and the Artist page share `SavedBadges`, filled green and gold, and `useSavedAlbums`, with the same message and Retry when it cannot be loaded which Albums are saved
- Review of the epic: six findings were fixed. An outdated page deletes no Copy that no question named, built together with [46/01](../46-catalog-and-artwork-follow-ups/issues/01-refuse-a-save-when-the-saved-selections-changed.md); changes wait for each other, so a heart never shows an older state; and the offer's toast lets presses through to an open dialog, gives the focus to nothing that is closing and has room for its Spinner. The Answers of [02](./issues/02-confirm-in-discfolios-own-dialog.md), [04](./issues/04-wish-for-editions-and-releases-from-their-hearts.md) and [05](./issues/05-offer-to-remove-a-fulfilled-wish.md) describe them

## Issue order

| Ticket                                                                                                                  | Blocked by | Status   |
| ----------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Choose the wish popover, hints and confirmation](./issues/01-choose-the-wish-popover-hints-and-confirmation.md)    | None       | resolved |
| [02: Confirm in Discfolio's own dialog](./issues/02-confirm-in-discfolios-own-dialog.md)                                | 01         | resolved |
| [03: Wish for an Album](./issues/03-wish-for-an-album.md)                                                               | 01, 02     | resolved |
| [04: Wish for Editions and Releases from their hearts](./issues/04-wish-for-editions-and-releases-from-their-hearts.md) | 03         | resolved |
| [05: Offer to remove a fulfilled wish](./issues/05-offer-to-remove-a-fulfilled-wish.md)                                 | 01, 04     | resolved |
| [06: Show in search what is already saved](./issues/06-show-in-search-what-is-saved.md)                                 | None       | resolved |
