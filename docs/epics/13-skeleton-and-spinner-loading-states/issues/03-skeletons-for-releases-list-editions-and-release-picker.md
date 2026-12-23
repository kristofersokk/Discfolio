# 03: Skeletons for the Releases list, Editions area and Release picker

**Type:** implementation

**What to build:** The Releases list shows skeleton Edition groups and rows in the layout from epic 12 while loading; the Editions and membership area and the collection buttons on the album page show skeletons while membership loads, so no unready button can be clicked; and the collection dialog's Release picker shows skeleton rows and keeps its size.

**Blocked by:** 01: Skeleton and Spinner components, and pending buttons.

**Status:** resolved

- [x] Each loading region sets `aria-busy` and keeps a visually hidden status message announcing loading and completion; no visible text-only loading message remains.
- [x] A failed load replaces skeletons with the existing error and retry message.
- [x] Browser tests hold or delay the response and check what is shown and announced while waiting and afterwards, not CSS classes.
- [x] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.

## Answer

**Built** (new file `src/app/albums/[id]/release-list-skeleton.tsx`; CSS at the end of `globals.css`):

- Releases list: while Releases load, skeleton Edition groups (header with name and details, rows with cover, title, collection buttons, metadata line and chips) use the epic 12 group and row layout, on desktop and the phone big-cover layout. With Releases already shown (discovery still running) one more skeleton group follows them, on purpose: new Releases can land in any Edition group, so the extra group is shown after the shown groups rather than inside one. The panel keeps `aria-busy`; the old visible "Loading releases..." is now a visually hidden live status that reads "Loading releases..." and then "Releases loaded.".
- Editions area: while membership loads, two skeleton Edition cards replace the cards, the section is `aria-busy`, and its hidden status reads "Loading Editions..." then "Editions loaded.". The hero's Library and Wishlist buttons are skeletons until then, so no unready button can be pressed.
- Release picker: skeleton checkbox rows (3) in the picker, which is `aria-busy`, with a hidden "Loading Releases..." status.
- Errors replace the skeletons with the existing error and Retry (list) or error message (picker).

**Tests.** `tests/releases-loading-browser.test.ts` holds or fails the `releases` and `selections` responses with `page.route` and checks the skeletons, `aria-busy`, hidden status text, no pressable collection buttons, the loaded content and announcement, and the error states.

**Screenshots** (demo mode, loads held, outlined in red, desktop 1280 and mobile 390):
[Releases list desktop](../screenshots/13-03/13-03-releases-list-desktop.png),
[mobile](../screenshots/13-03/13-03-releases-list-mobile.png);
[Editions area desktop](../screenshots/13-03/13-03-editions-area-desktop.png),
[mobile](../screenshots/13-03/13-03-editions-area-mobile.png);
[Release picker desktop](../screenshots/13-03/13-03-release-picker-desktop.png),
[mobile](../screenshots/13-03/13-03-release-picker-mobile.png).

**Known failure, not from this ticket:** `tests/artist-browser.test.ts` "unified search finds Artists..." (ticket 04's loading block) already fails on the integration tip.
