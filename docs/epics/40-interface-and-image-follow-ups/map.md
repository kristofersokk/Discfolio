# 40: Interface and image follow-ups — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets are separate, apart from 02, which waits for its design (01) and for 03, as both change the failed cover.
- 03 and 05 change the same two image components, and 09 and 10 the same module, so do not build either pair at the same time.
- [01](./issues/01-choose-the-retry-of-small-failed-covers.md): A failed cover of up to 104 px is one button filling the cover, with the error mark above "Retry"; larger covers stay as they are. The 104 px desktop Release row was added in 40/02.
- [03](./issues/03-keep-the-focus-when-retry-removes-its-button.md): A pressed Retry moves the focus to a named area that stays while its content changes, through `focusAfterRetry` in `src/app/retry-focus.ts`.
- [02](./issues/02-fit-the-retry-in-small-failed-covers.md): A failed cover of up to 104 px, measured on its own frame, shows one Retry button filling it, through the shared `FailedCover`; every Retry is named after its cover.
- [08](./issues/08-check-image-bytes-when-storing-and-reading.md): The first bytes alone decide whether an image is stored or read, and its type; the content type sent is ignored
- [09](./issues/09-keep-long-commons-credits-short.md): A CC0 or public-domain credit is its first line; one stored before is looked up once more, at its own source
- [10](./issues/10-accept-the-pdm-owner-licence-name.md): PDM-owner is accepted only when the file page links the Public Domain Mark, as Commons sends no licence link for it
- [05](./issues/05-finish-failed-image-requests.md): Both image components cancel the body of every answer they do not use; the Album artwork is left to 13
- [04](./issues/04-keep-the-focus-after-undoing-a-move.md): "Undo move" gives the focus to the new menu button of the Release through the same `refocusRelease` as the move dialog, once the undo has succeeded
- [07](./issues/07-keep-the-row-buttons-beside-a-long-release-title.md): A long Release title wraps beside the row buttons and menu, which stay level with its first line; where a row is too narrow for both buttons beside it, they stand above each other
- [06](./issues/06-fit-the-album-panel-at-any-width.md): The Album panel stands its cover above the text where the panel, not the window, is at most 39.5rem wide; result cards put their details below the cover when enlarged text leaves no room beside it
- [12](./issues/12-half-of-the-pdm-owner-files-have-no-mark-link.md): The licence name PDM-owner alone is enough; the app supplies the link to the Public Domain Mark
- [16](./issues/16-put-the-row-buttons-under-the-menu-in-narrow-release-rows.md): A narrow Release row, by the width of the Releases list, has the ⋯ menu with icon-only Library and Wishlist buttons under it; each row holds the button pair twice so that the keyboard order is the order seen, and phones no longer have the actions in the menu
- [15](./issues/15-break-long-release-dates-on-phones-with-large-text.md): Fixed in 16: a date wider than its line breaks
- [17](./issues/17-put-the-type-chip-after-the-name-in-result-cards.md): On the Search page the type chip follows the last word of the name and wraps whole; discography cards have no type chip

## Issue order

| Ticket                                                                                                                                    | Blocked by | Status       |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Choose the retry of small failed covers](./issues/01-choose-the-retry-of-small-failed-covers.md)                                     | None       | resolved     |
| [02: Fit the retry in small failed covers](./issues/02-fit-the-retry-in-small-failed-covers.md)                                           | 01, 03     | resolved     |
| [03: Keep the focus when Retry removes its button](./issues/03-keep-the-focus-when-retry-removes-its-button.md)                           | None       | resolved     |
| [04: Keep the focus after undoing a move](./issues/04-keep-the-focus-after-undoing-a-move.md)                                             | None       | resolved     |
| [05: Finish failed image requests](./issues/05-finish-failed-image-requests.md)                                                           | None       | resolved     |
| [06: Fit the Album panel at any width](./issues/06-fit-the-album-panel-at-any-width.md)                                                   | None       | resolved     |
| [07: Keep the row buttons beside a long Release title](./issues/07-keep-the-row-buttons-beside-a-long-release-title.md)                   | None       | resolved     |
| [08: Check image bytes when storing and reading](./issues/08-check-image-bytes-when-storing-and-reading.md)                               | None       | resolved     |
| [09: Keep long Commons credits short](./issues/09-keep-long-commons-credits-short.md)                                                     | None       | resolved     |
| [10: Accept the PDM-owner licence name](./issues/10-accept-the-pdm-owner-licence-name.md)                                                 | None       | resolved     |
| [11: Show that a retried Album artwork loads](./issues/11-show-that-a-retried-album-artwork-loads.md)                                     | None       | needs-triage |
| [12: Accept PDM-owner by its licence name alone](./issues/12-half-of-the-pdm-owner-files-have-no-mark-link.md)                            | 10         | resolved     |
| [13: Finish failed Album artwork requests](./issues/13-finish-failed-album-artwork-requests.md)                                           | None       | needs-triage |
| [14: Leave room beside the expanded sidebar with large text](./issues/14-leave-room-beside-the-sidebar-with-large-text.md)                | None       | needs-triage |
| [15: Break long Release dates on phones with large text](./issues/15-break-long-release-dates-on-phones-with-large-text.md)               | None       | resolved     |
| [16: Put the row buttons under the menu in narrow Release rows](./issues/16-put-the-row-buttons-under-the-menu-in-narrow-release-rows.md) | 07         | resolved     |
| [17: Put the type chip after the name in result cards](./issues/17-put-the-type-chip-after-the-name-in-result-cards.md)                   | None       | resolved     |
| [18: Keep the focus on the Search page buttons](./issues/18-keep-the-focus-on-the-search-page-buttons.md)                                 | None       | needs-triage |
