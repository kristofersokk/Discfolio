# 02: Fit the retry in small failed covers

**Type:** implementation

**What to build:** The fix for [23/07](../../23-ui-follow-ups/issues/07-fit-the-retry-in-small-failed-covers.md). Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 03

**Status:** claimed

- [ ] Nothing of the message or Retry is cut off or sticks out at any cover size, at 1280 and 390 wide.
- [x] Retry has an accessible name that says which cover it loads, and the failure is still announced.
- [x] The pressable area is at least 24 by 24 pixels.
- [ ] A browser test measures the Retry against its cover at each size.

## Answer

Not finished: a Release row's cover on desktop is 104 px, just above the 100 px of [40/01](./01-choose-the-retry-of-small-failed-covers.md), and today's "Retry artwork" button, 117 px wide, sticks out 6.6 px on each side of it. The sheet of 40/01 did not show this cover, so its look is left as it was until the user chooses: [the row now and two options](../screenshots/40-02/release-row-1280-options.png). The first and last criteria wait for that.

Everything else is built as chosen. A failed cover of up to 100 px (6.25rem, so it grows with the text size) is one button that fills the cover, with the error mark above "Retry"; a larger one keeps its message and button.

- Both cover components, `ReleaseArtwork` and `AlbumArtwork`, show the new shared `FailedCover` (in the gallery). The size is a container query on the cover's own frame, so the frame still keeps the focus after Retry.
- This includes the 80 px covers of the search results and the Artist page's discography, whose message and button were cut off too. They are `filled`, as they sit in an outlined card.
- Every Retry is named after its cover, such as "Retry artwork of Full Circle". The message stays an alert or status for screen readers when it is not visible.
- The focus ring of a small cover's Retry is inside the cover, where the frame does not cut it off.

Tests: `tests/failed-cover-browser.app.test.ts` measures the cover, button and message at 40, 48, 64, 71, 80 and 100 px and on the larger covers. Seen failing before the change: at every small size the button was outside the cover, by 5 to 50 px, and on the larger covers no Retry had the name of its cover (time-out). These failures were seen against the demo server instead of the test build, because other worktrees held the test queue.

Reviewed in the demo at both widths, also with 200% text at 390. What changed is the cover: the cut-off message and button are now one button. The pictures were taken with a script instead of `npm run shot`, which cannot fail the image requests.

- Collection dialog: [1280 wide](../screenshots/40-02/collection-dialog-1280.png), [390 wide](../screenshots/40-02/collection-dialog-390.png)
- Edition card: [1280 wide](../screenshots/40-02/edition-card-1280.png) (unchanged), [390 wide](../screenshots/40-02/edition-card-390.png)
- Release row: [390 wide](../screenshots/40-02/release-row-390.png)
- Discography card: [1280 wide](../screenshots/40-02/discography-card-1280.png), [390 wide](../screenshots/40-02/discography-card-390.png)

Not tested with a screen reader.
