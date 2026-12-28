# 03: Keep the focus when Retry removes its button

**Type:** implementation

**What to build:** The fix for [20/05](../../20-search-and-refresh-controls/issues/05-discography-retry-loses-focus.md) and [32/04](../../32-image-caching-follow-ups/issues/04-keep-focus-when-retry-removes-its-button.md). A Retry that removes its own button moves the focus to the area that replaces it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] On the Artist page, Retry, "Retry eligibility" and "Retry saved albums" in `src/app/artists/[id]/discography.tsx` move the focus to the status line.
- [x] A failed Artist image and a failed Release cover move it to the image's own frame, which has an accessible name and keeps the focus while the image loads and once it is shown, is missing or fails again.
- [x] Every other Retry in the app is checked, and one with the same flaw is fixed too. The Answer lists them.
- [x] The focus moves only when the pressed button had it, and the page does not scroll.
- [x] Browser tests press each Retry with the keyboard and check the focus.

## Answer

`focusAfterRetry` in `src/app/retry-focus.ts` moves the focus from a pressed Retry to the area that replaces it, only if the button had the focus and without scrolling. `retryAreaProps` gives that area a name (`role="group"`) and `tabIndex={-1}` from the failure on, so areas that never failed add nothing for screen readers.

Every Retry in the app:

| Retry                                                         | Had the flaw                                                                                 | Focus goes to                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Artist page: Retry, "Retry eligibility", "Retry saved albums" | yes                                                                                          | the status line                                                   |
| Artist image                                                  | yes                                                                                          | its frame, "… Artist image"                                       |
| Release cover (Releases list and exact Release picker)        | yes                                                                                          | its frame, "… Release artwork"                                    |
| Album artwork, everywhere                                     | yes, once the image arrived                                                                  | its frame, "Album artwork"                                        |
| Library and Wishlist                                          | yes                                                                                          | the area of the list, "Library" or "Wishlist"                     |
| Album page that failed to load                                | yes                                                                                          | the page's section, "Album"                                       |
| Releases list on the Album page                               | yes                                                                                          | the status area where the button was, "Releases status"           |
| Edition selections on the Album page                          | yes                                                                                          | the status area where the button was, "Edition selections status" |
| Search page: "Retry … search" and "Retry refreshing …"        | no, but it also took the focus after a click that did not focus the button, and could scroll | the status line, as before                                        |

"Reload page", which takes the Retry's place when it is unknown whether a change was saved, reloads the whole page and is left as it was.

The Artist image and the Release cover now have one frame element (`.artist-image`, `.release-artwork`) around every state, and their styles moved to it. The sizes measured in the demo are those the styles gave before: 104 and 100 pixels in the Releases list, 64 and 48 in the picker, 320 for the Artist image. The failed cover's own look is unchanged.

Tests: `tests/retry-focus-browser.app.test.ts` presses each Retry above with the keyboard, except those of the Search page, which `tests/browser.app.test.ts` already did. The click without focus and the unscrolled page are checked for the images; the page's scroll also for the Artist page. Seen failing before the change: the status line and the Release cover did not have the focus (`false !== true`); the other areas did not exist as named groups, so looking for them timed out. Without `preventScroll`, the scroll checks fail.

Reviewed in the demo at both widths. What changed is that after pressing Retry, the image's frame has the app's yellow focus ring while the image loads; before, nothing had it. The ring in the pictures is the app's own, not drawn on them; a focused row also has its usual thin ring.

- Artist image: [1280 wide](../screenshots/40-03/artist-image-retried-1280.png), [390 wide](../screenshots/40-03/artist-image-retried-390.png)
- Release cover: [1280 wide](../screenshots/40-03/release-cover-retried-1280.png), [390 wide](../screenshots/40-03/release-cover-retried-390.png)

They were taken with a script instead of `npm run shot`, which cannot press a key or hold an answer. Not tested with a screen reader.
