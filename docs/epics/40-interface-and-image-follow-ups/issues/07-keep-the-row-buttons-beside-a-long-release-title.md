# 07: Keep the row buttons beside a long Release title

**Type:** implementation

**What to build:** The fix for [23/08](../../23-ui-follow-ups/issues/08-keep-the-row-buttons-beside-a-long-release-title.md). On wide screens a Release row's Library and Wishlist buttons and ⋯ menu stay at the top right, and a long title wraps beside them, as 23/02 did for the menu on phones. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] With a title too long for one line, the buttons and the menu are level with the title's first line at every width where the row has buttons.
- [x] Rows with a short title look as they do now.
- [x] With enlarged text that leaves no room for the title, the buttons may go below it; nothing overlaps or is cut.
- [x] A browser test measures the positions, as the one for phones does.

## Answer

Only CSS changed, in `src/app/globals.css`. Wider than phones, the title of a Release row wraps beside the Library and Wishlist buttons and the ⋯ menu, which stay level with its first line. What the row does follows its own width, because the sidebar takes a varying part of the window:

- Where both buttons and a long title fit (more than 25rem for the row's text, such as at 1024 and 1280 wide), the buttons stay side by side.
- Below that, a title that needs the room puts the Wishlist button under the Library button. At 768 wide the row's text has 265 pixels and the buttons with the menu take 244 of them, so side by side they would leave the title about 20. The ticket did not settle this. A title that fits beside both buttons keeps them side by side, as before.
- With enlarged text that leaves no room for even one button beside the title (14.5rem or less), the title has a line of its own, with the buttons below it and the menu beside or below them, at the right.

Short titles were measured in the demo from 481 to 1280 wide: the title, buttons and menu are where they were. The exception is where they did not fit on one line before, such as "Ten" at 768 wide, whose menu had dropped below. Phone rows are unchanged.

Test: "on wider screens the Release row buttons and menu stay beside the first line of the title" in `tests/album-phone-layout-browser.app.test.ts` measures four titles at six widths from 1280 to 481, and with 32 pixel text at 1400 and 1280. Seen failing before the change: with the long title at 1280 wide, the buttons were on the line below it.

Reviewed in the demo with one Release given a long title, beside one with a short title:

- 1280 wide: [before](../screenshots/40-07/before-1280.png), [after](../screenshots/40-07/long-title-1280.png)
- 768 wide: [before](../screenshots/40-07/before-768.png), [after](../screenshots/40-07/long-title-768.png)
- 390 wide, unchanged: [after](../screenshots/40-07/long-title-390.png)

They were taken with a script, because `npm run shot` cannot change a title.
