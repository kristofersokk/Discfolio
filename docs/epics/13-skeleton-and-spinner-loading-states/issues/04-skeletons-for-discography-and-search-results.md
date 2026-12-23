# 04: Skeletons for the discography and search results

**Type:** implementation

**What to build:** An Artist's discography shows skeleton cards while loading, with the "Loaded X of Y" progress still announced, and saved-status badges show a small skeleton while checking so cards keep their size. Search results show skeleton rows while searching, and refresh and load-more show skeleton rows below the existing results.

**Blocked by:** 01: Skeleton and Spinner components, and pending buttons.

**Status:** resolved

- [x] Each loading region sets `aria-busy` and keeps a visually hidden status message announcing loading and completion; no visible text-only loading message remains.
- [x] A failed load replaces skeletons with the existing error and retry message.
- [x] Browser tests hold or delay the response and check what is shown and announced while waiting and afterwards, not CSS classes.
- [x] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.

## Answer

**Built.**

- `src/app/browse-card-skeleton.tsx`: `BrowseCardSkeletons`, a list of
  skeleton cards shaped like the result cards (artwork, type badge, title and
  line), hidden from assistive technology. It sits after the animated results
  list, not inside it, so it leaves at once when results arrive; after
  existing results it continues their grid. `SavedStatusSkeleton` takes a
  saved-status badge's place, and `LoadingStatusText` keeps a loading
  message as a visually hidden status with a Skeleton line where the finished
  status appears, so the status line doesn't jump.
- Discography: six skeleton cards while the catalog loads with nothing shown,
  three below the cards already shown while later pages load. The list sets
  `aria-busy`; "Loaded X of Y catalog entries" and the other loading
  messages stay announced in the status. While the Library and Wishlist load,
  each card shows a badge Skeleton, and "Checking saved album status..." is a
  hidden live message, then "Saved album status checked."
- Search: each section sets `aria-busy` and shows three skeleton cards while
  searching (also during the typing debounce), and below existing results
  during refresh and load-more. Status messages for results and failures stay
  visible.
- A failed load drops the skeletons for the existing error and Retry.
- Tests: `tests/browser.test.ts` ("search results show skeleton rows…") and
  the loading block at the end of `tests/artist-browser.test.ts` hold the
  responses and check `aria-busy`, the skeletons, the hidden but announced
  status text, the error and Retry, and the content afterwards.

**Final screenshots** (demo mode, responses held by Playwright, outlined in red):
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-04\13-04-final-discography-loading-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-04\13-04-final-discography-loading-mobile.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-04\13-04-final-discography-more-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-04\13-04-final-discography-more-mobile.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-04\13-04-final-search-loading-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-04\13-04-final-search-loading-mobile.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-04\13-04-final-search-more-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-04\13-04-final-search-more-mobile.png`.
