# 41: Album wishes and a direct Wishlist — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The design round (01) can be held together with [42/01](../42-artist-page/issues/01-choose-the-artist-page-layout.md) when both epics are open.
- 02 and 03 change the same collection code, so 03 waits for 02.

## Issue order

| Ticket                                                                                                                  | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Choose the wish popover, hints and confirmation](./issues/01-choose-the-wish-popover-hints-and-confirmation.md)    | None       | ready-for-agent |
| [02: Confirm in Discfolio's own dialog](./issues/02-confirm-in-discfolios-own-dialog.md)                                | 01         | ready-for-agent |
| [03: Wish for an Album](./issues/03-wish-for-an-album.md)                                                               | 01, 02     | ready-for-agent |
| [04: Wish for Editions and Releases from their hearts](./issues/04-wish-for-editions-and-releases-from-their-hearts.md) | 03         | ready-for-agent |
| [05: Offer to remove a fulfilled wish](./issues/05-offer-to-remove-a-fulfilled-wish.md)                                 | 01, 04     | ready-for-agent |
