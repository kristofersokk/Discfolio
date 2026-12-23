# 02: Skeletons for the Library, Wishlist, navigation counts, album hero and artwork

**Type:** implementation

**What to build:** The Library and Wishlist show skeleton cards while loading, the navigation counts show a skeleton pill, the album page shows a skeleton hero while the Album loads, and artwork shows a skeleton box of its final size before fading in, replacing the "Loading artwork" and "Loading exact cover" text.

**Blocked by:** 01: Skeleton and Spinner components, and pending buttons.

**Status:** resolved

- [x] Each loading region sets `aria-busy` and keeps a visually hidden status message announcing loading and completion; no visible text-only loading message remains.
- [x] A failed load replaces skeletons with the existing error and retry message.
- [x] Browser tests hold or delay the response and check what is shown and announced while waiting and afterwards, not CSS classes.
- [x] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.

## Answer

**Built** (each mirrors its real layout with `Skeleton`):

- Library and Wishlist: while the list loads, 12 Skeleton cards in the
  collection grid (artwork square, title, credits, Edition line) sit in an
  `aria-busy` region with a visually hidden "Loading Library..." or "Loading
  Wishlist..." status. The loaded "Showing X of Y albums" status announces
  completion. The filter bar is not skeletoned, to keep epic 12's restyle of
  it separate; it appears with the grid once the list has loaded.
- Navigation counts: a Skeleton pill replaces the "…" while a count loads, and
  the link is `aria-busy`. Its "Loading count" description stays.
- Album hero: while the Album loads, the hero keeps its artwork frame and
  shows Skeletons for the title, credits and the three action buttons, in an
  `aria-busy` hero with a visually hidden "Loading album..." status.
- Artwork: `AlbumArtwork` shows a Skeleton filling its frame instead of
  "Loading artwork...", and the frame is `aria-busy`; the image still fades
  in. Artwork is decorative and its old text was hidden from screen readers,
  so it has no status message, to avoid one announcement per card.
  `ReleaseArtwork` shows a square Skeleton in an `aria-busy` box with a
  visually hidden "Loading exact cover..." status.
- Errors: the existing error and Retry messages replace the Skeletons.

**Tests.** `tests/browser.test.ts` holds the Library and Wishlist response,
the Album and album artwork, and checks the Skeletons, `aria-busy` and the
visually hidden status while held, then the loaded content and, for failures,
the error and Retry with no Skeleton left. `tests/release-discovery-browser.test.ts`
holds the exact cover the same way.

**Final screenshots** (demo mode, the loads held by Playwright, outlined in
red, desktop 1280 and mobile 390):
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-library-grid-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-library-grid-mobile.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-wishlist-grid-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-wishlist-grid-mobile.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-navigation-counts-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-navigation-counts-mobile.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-album-hero-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-album-hero-mobile.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-artwork-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-artwork-mobile.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-release-artwork-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-02\13-02-final-release-artwork-mobile.png`.
