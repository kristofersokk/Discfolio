# 23: UI follow-ups — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets touch separate parts of the UI and can run in any order. Each is a design round with the user.
- [04](./issues/04-decide-on-the-duplicate-phone-release-actions.md): On phones a Release row has no Library and Wishlist buttons; its ⋯ menu keeps the actions and shows the Spinner while one is saved
- [02](./issues/02-keep-the-release-actions-menu-beside-long-titles.md): On phones the title takes the room of the row buttons and the ⋯ menu stays at the top right, level with its first line
- [03](./issues/03-show-which-releases-the-collector-moved.md): A Release the collector moved shows an arrow and "Moved here by you" on its own line under the date
- [05](./issues/05-give-button-a-wrapping-option.md): A `wrap` option on Button: centred, tight balanced lines, CSS only; one line is as high as any Button.
- [01](./issues/01-remove-nested-thin-borders.md): Covers have no frame, buttons inside an outlined box are filled grey, "On Wishlist" is solid gold and the dialog's Format tabs have a tinted track; outlined boxes keep their outline

## Issue order

| Ticket                                                                                                                  | Blocked by | Status       |
| ----------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Remove nested thin borders](./issues/01-remove-nested-thin-borders.md)                                             | None       | resolved     |
| [02: Keep the Release actions menu beside long titles](./issues/02-keep-the-release-actions-menu-beside-long-titles.md) | None       | resolved     |
| [03: Show which Releases the collector moved](./issues/03-show-which-releases-the-collector-moved.md)                   | None       | resolved     |
| [04: Decide on the duplicate phone Release actions](./issues/04-decide-on-the-duplicate-phone-release-actions.md)       | None       | resolved     |
| [05: Give Button a wrapping option](./issues/05-give-button-a-wrapping-option.md)                                       | None       | resolved     |
| [06: Keep the focus after undoing a move](./issues/06-keep-the-focus-after-undoing-a-move.md)                           | None       | needs-triage |
| [07: Fit the retry in small failed covers](./issues/07-fit-the-retry-in-small-failed-covers.md)                         | None       | needs-triage |
| [08: Keep the row buttons beside a long Release title](./issues/08-keep-the-row-buttons-beside-a-long-release-title.md) | None       | needs-triage |
