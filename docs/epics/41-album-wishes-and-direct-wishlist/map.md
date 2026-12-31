# 41: Album wishes and a direct Wishlist — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The design round (01) can be held together with [42/01](../42-artist-page/issues/01-choose-the-artist-page-layout.md) when both epics are open.
- 02 and 03 change the same collection code, so 03 waits for 02.
- [01](./issues/01-choose-the-wish-popover-hints-and-confirmation.md): Popover B with chips, a count on the heart with a tooltip and the sentence in the popover, a gold "Any edition" chip with Formats below, one confirmation dialog with cover and list, and a toast that names the fulfilled wishes for 12 seconds.
- [02](./issues/02-confirm-in-discfolios-own-dialog.md): One shared `ConfirmationDialog` with the `useConfirmation` hook asks about removals and discarded edits, lists exactly what goes, and the browser's own dialogs are refused by `no-alert`.

## Issue order

| Ticket                                                                                                                  | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Choose the wish popover, hints and confirmation](./issues/01-choose-the-wish-popover-hints-and-confirmation.md)    | None       | resolved        |
| [02: Confirm in Discfolio's own dialog](./issues/02-confirm-in-discfolios-own-dialog.md)                                | 01         | resolved        |
| [03: Wish for an Album](./issues/03-wish-for-an-album.md)                                                               | 01, 02     | ready-for-agent |
| [04: Wish for Editions and Releases from their hearts](./issues/04-wish-for-editions-and-releases-from-their-hearts.md) | 03         | ready-for-agent |
| [05: Offer to remove a fulfilled wish](./issues/05-offer-to-remove-a-fulfilled-wish.md)                                 | 01, 04     | ready-for-agent |
