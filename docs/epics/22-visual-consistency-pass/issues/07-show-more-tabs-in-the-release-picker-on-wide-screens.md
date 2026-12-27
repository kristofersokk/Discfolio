# 07: Show more tabs in the Release picker on wide screens

**Type:** implementation

**What to build:** On wide screens the collection dialog's exact Release picker is narrower than its format tabs (401 px for 459 px at 1280 wide), so "Unknown" is cut off and only a thin scrollbar shows that there is more. The fade and chevron that ticket 05 gave phones show there too, wherever the tabs do not fit. The user chose this on 2026-12-27.

**Blocked by:** 05

**Status:** resolved

- [x] At any window width, tabs that do not fit show the fade and chevron on each side with more tabs, and tabs that fit show neither.
- [x] A browser test covers the Release picker in the dialog at 1280 wide.
- [x] Screenshots of the picker at 1280 and 390 wide are attached to the Answer.

## Answer

The fade and chevron that [05](./05-fix-the-album-page-phone-layout.md) gave phones now show at any window width, on each side of the format tabs that hides more, and the tracks have no scrollbar. The only change is that the `@media (max-width: 30rem)` limit is gone, so the Releases list and the collection dialog's exact Release picker behave alike, and tabs that fit look as before. The component gallery has a "Segmented, too narrow" example.

Tests seen failing before the change: in `tests/release-picker-tabs-browser.app.test.ts` no chevron showed at the end of the dialog's tabs at 1280 wide (`1280px, at the start`, `after: false` instead of `true`), and in `tests/component-gallery-browser.app.test.ts` the narrow example had no chevron (`Segmented, too narrow`, `0 !== 1`). The tab helpers the two Release tab tests share are in `tests/support/format-tabs.ts`.

Screenshots of the dialog's picker from the demo: [1280](../screenshots/22-07/22-07-picker-1280.png), [390](../screenshots/22-07/22-07-picker-390.png).
