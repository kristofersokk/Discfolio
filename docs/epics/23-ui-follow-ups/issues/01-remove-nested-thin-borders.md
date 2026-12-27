# 01: Remove nested thin borders

**Type:** design

**What to build:** The work of [12/05](../../12-releases-list-and-shared-format-selector/issues/05-remove-nested-thin-borders-elsewhere.md). Find every place where a thin-bordered element sits inside a thin-bordered container, in demo mode at desktop and phone widths, and list them in the Answer with a cropped screenshot each. Remove the pattern in each place through prototype design rounds with the user; split places that need more work into further tickets in this epic.

**Blocked by:** None

**Status:** resolved

- [x] Every nested thin border found is listed with a cropped screenshot.
- [x] Each is removed, or split into its own ticket.

## Answer

The user chose the design on 2026-12-27 (see the [spec](../spec.md)). Cards, panels, dialogs and toasts keep their outline; what sat inside one with a second outline lost it. The screenshots show the built result, from the demo; "Reload page" was reached with a faked response.

| Place                                            | Change                                           | Desktop                                                            | Phone                                                            |
| ------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Library cards                                    | cover frame removed                              | [1280](../screenshots/23-01/01-library-cards-1280.png)             | [390](../screenshots/23-01/01-library-cards-390.png)             |
| Wishlist cards                                   | cover frame removed                              | [1280](../screenshots/23-01/02-wishlist-cards-1280.png)            | [390](../screenshots/23-01/02-wishlist-cards-390.png)            |
| Search results                                   | cover frame removed                              | [1280](../screenshots/23-01/03-search-cards-1280.png)              | [390](../screenshots/23-01/03-search-cards-390.png)              |
| Artist discography                               | cover frame removed                              | [1280](../screenshots/23-01/04-discography-cards-1280.png)         | [390](../screenshots/23-01/04-discography-cards-390.png)         |
| Album panel                                      | cover frame removed, Library and Wishlist filled | [1280](../screenshots/23-01/05-album-panel-1280.png)               | [390](../screenshots/23-01/05-album-panel-390.png)               |
| Album panel, on the Wishlist                     | solid gold                                       | [1280](../screenshots/23-01/06-album-panel-on-wishlist-1280.png)   | [390](../screenshots/23-01/06-album-panel-on-wishlist-390.png)   |
| Edition cards                                    | cover frame removed, Library and Wishlist filled | [1280](../screenshots/23-01/07-edition-cards-1280.png)             | [390](../screenshots/23-01/07-edition-cards-390.png)             |
| Edition cards, on the Wishlist                   | solid gold                                       | [1280](../screenshots/23-01/08-edition-cards-on-wishlist-1280.png) | [390](../screenshots/23-01/08-edition-cards-on-wishlist-390.png) |
| Library, no match                                | "Clear filters" filled                           | [1280](../screenshots/23-01/09-library-no-match-1280.png)          | [390](../screenshots/23-01/09-library-no-match-390.png)          |
| Wishlist, no match                               | "Clear filters" filled                           | [1280](../screenshots/23-01/10-wishlist-no-match-1280.png)         | [390](../screenshots/23-01/10-wishlist-no-match-390.png)         |
| Collection dialog                                | "Close" filled                                   | [1280](../screenshots/23-01/11-collection-dialog-1280.png)         | [390](../screenshots/23-01/11-collection-dialog-390.png)         |
| Collection dialog, unconfirmed save              | "Reload page" filled                             | [1280](../screenshots/23-01/26-dialog-reload-1280.png)             | [390](../screenshots/23-01/26-dialog-reload-390.png)             |
| Collection dialog, exact Releases                | Format tabs in a tinted track without an outline | [1280](../screenshots/23-01/12-format-tabs-1280.png)               | [390](../screenshots/23-01/12-format-tabs-390.png)               |
| Collection dialog, failed exact cover (new find) | "Retry artwork" filled                           | [1280](../screenshots/23-01/17-picker-retry-artwork-1280.png)      | [390](../screenshots/23-01/17-picker-retry-artwork-390.png)      |
| Metadata dialogs                                 | "Close" filled                                   | [1280](../screenshots/23-01/13-metadata-dialog-1280.png)           | [390](../screenshots/23-01/13-metadata-dialog-390.png)           |
| Move dialog                                      | "Cancel" filled                                  | [1280](../screenshots/23-01/14-move-dialog-1280.png)               | [390](../screenshots/23-01/14-move-dialog-390.png)               |
| Rename dialog                                    | "Cancel" filled                                  | [1280](../screenshots/23-01/15-rename-dialog-1280.png)             | [390](../screenshots/23-01/15-rename-dialog-390.png)             |
| Toasts                                           | "Dismiss" filled                                 | [1280](../screenshots/23-01/16-toast-1280.png)                     | [390](../screenshots/23-01/16-toast-390.png)                     |

- `Button` has two new variants: `filled` (grey, tokens `--filled` and `--filled-hover`) and `wishlist` (solid gold). `CollectionAction` takes `offVariant='filled'` and `ReleaseArtwork` takes `retryVariant='filled'` where they sit in an outlined box. The unused token `--wishlist-mark` is gone.
- "On Wishlist" is solid gold everywhere, also in Release rows. A Release row's "Library" and "Wishlist" keep their outline when off, because Release rows and their groups have no outline.
- A cover has no frame, and a missing or failed one has the page colour, in Release rows too. A loading cover keeps the shared pulsing Skeleton, with the page colour behind it.
- A pending filled button has yellow text and Spinner without the yellow outline; a pending "On Wishlist" stays gold.
- Buttons directly on the page, such as Retry and "Load more", keep their outline. Chips, badges, fields, checkboxes, radios and switches are exempt.

| State                                   | Desktop                                                        | Phone                                                        |
| --------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------ |
| Missing cover, Library cards            | [1280](../screenshots/23-01/18-missing-library-cards-1280.png) | [390](../screenshots/23-01/18-missing-library-cards-390.png) |
| Missing cover, Album panel              | [1280](../screenshots/23-01/19-missing-album-panel-1280.png)   | [390](../screenshots/23-01/19-missing-album-panel-390.png)   |
| Missing cover, Edition cards            | [1280](../screenshots/23-01/20-missing-edition-cards-1280.png) | [390](../screenshots/23-01/20-missing-edition-cards-390.png) |
| Failed cover, Edition cards             | [1280](../screenshots/23-01/21-failed-edition-cards-1280.png)  | [390](../screenshots/23-01/21-failed-edition-cards-390.png)  |
| Loading cover, Edition cards            | [1280](../screenshots/23-01/22-loading-edition-cards-1280.png) | [390](../screenshots/23-01/22-loading-edition-cards-390.png) |
| Missing cover, Release rows             | [1280](../screenshots/23-01/23-missing-release-rows-1280.png)  | [390](../screenshots/23-01/23-missing-release-rows-390.png)  |
| Release rows: solid gold On Wishlist    | [1280](../screenshots/23-01/24-release-rows-1280.png)          | [390](../screenshots/23-01/24-release-rows-390.png)          |
| Every state in a box, component gallery | [1280](../screenshots/23-01/25-gallery-in-a-box-1280.png)      | [390](../screenshots/23-01/25-gallery-in-a-box-390.png)      |

Contrast, measured in the demo:

| Button                    | Text, rest / hover | Against the card, rest / hover |
| ------------------------- | ------------------ | ------------------------------ |
| Filled grey, Album panel  | 6.94 / 5.41        | 1.60 / 2.06                    |
| Filled grey, Edition card | 6.94 / 5.41        | 1.80 / 2.31                    |
| Filled grey, empty state  | 6.94 / 5.41        | 1.83 / 2.34                    |
| Gold, Album panel         | 7.58 / 5.99        | 5.93 / 4.69                    |
| Gold, Edition card        | 7.58 / 5.92        | 6.46 / 5.05                    |

Yellow text on a pending filled button has 4.86.

The button rule is in [the UI conventions](../../../conventions/ui.md#theme-and-components). `tests/nested-outlines-browser.app.test.ts` looks for nested outlines in the Library, the Wishlist, Search results, the Artist discography, the Album page, three of its dialogs and a toast.

Seen failing first: that test, on 100 `album-art` frames in the Library; `tests/button.test.ts` on the missing `bg-filled`; three tests in `tests/collection-action.test.ts` on `bg-filled`, `text-wishlist-foreground` and the pending gold colour; two in `tests/theme-palette.test.ts` on the new and removed tokens.

Found and left out: [07](./07-fit-the-retry-in-small-failed-covers.md), small failed covers cut off their retry.
