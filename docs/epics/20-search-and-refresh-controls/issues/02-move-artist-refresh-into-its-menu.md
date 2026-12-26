# 02: Move Artist refresh into its menu

**Type:** implementation

**What to build:** The Artist page's "Refresh discography" moves from the filter row into its "..." menu, with progress and errors shown like the Album page's refresh items.

**Blocked by:** None

**Status:** resolved

- [x] A browser test refreshes the discography from the menu.
- [x] The filter row holds only the filter and sort fields.

## Answer

"Refresh discography" is the first item of the Artist actions menu, as the refresh items are on the Album page, and the filter row holds only the filter and sort fields.

- While the catalog loads, the item is disabled and shows the Spinner. Both pages use one `RefreshMenuItem` (`src/app/catalog-source-menu.tsx`).
- A refresh shows its progress in the page's status line, such as "Refreshing discography: 25 of 30 catalog entries loaded...".
- The end is a toast: "Discography refreshed." or "Discography refresh failed.". A failure also keeps its error and Retry above the Albums, and the Albums stay.
- The item is also in the menu shown when only saved Albums name the Artist. If no name is known, there is no menu, and the failed load's Retry is the way to load again.

Test seen failing first: `tests/artist-browser.app.test.ts` timed out waiting for the menu item "Refresh discography". Its later steps (progress, failure and a new refresh after it) were written at the same time but were not reached in that failing run.

Screenshots from the demo, where the running and failed states hold or fail the catalog request:

- menu: [1280](../screenshots/20-02/20-02-menu-1280.png), [390](../screenshots/20-02/20-02-menu-390.png)
- refreshing: [1280](../screenshots/20-02/20-02-running-1280.png), [390](../screenshots/20-02/20-02-running-390.png)
- failed: [1280](../screenshots/20-02/20-02-failed-1280.png), [390](../screenshots/20-02/20-02-failed-390.png)
