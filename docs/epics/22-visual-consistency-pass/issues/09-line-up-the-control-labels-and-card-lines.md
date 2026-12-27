# 09: Line up the control labels and card lines

**Type:** implementation

**What to build:** Three small flaws found while looking over the Library and Wishlist pages in 06. The user chose on 2026-12-27 to fix them in this epic.

**Blocked by:** 06

**Status:** resolved

- [x] Where the controls are in one row, the "Format" label is level with the "Filter Library" (or "Filter Wishlist") and "Sort by" labels. It sat about 8 px lower at 1280 wide.
- [x] On cards, no line ends in the "·" between Edition and Format: when they do not fit on one line, the dot moves to the next line with the Format.
- [x] The text in the sort field starts at the same distance from its edge as the text in the filter field, on every page that uses both. It was about 4 px further right.
- [x] Browser tests cover the three.
- [x] Screenshots at 1280 and 390 wide are attached to the Answer.

## Answer

- In one row, the pills and fields now line up at the top instead of the bottom, so the three labels are level. The pills moved up 8 px with their label; no size changed.
- The dot and the Formats of an Edition line are one inline block, which moves to the next line as a whole.
- `SortField` has 4 px less padding on the left, because the browser sets a select's text that much further in. It is shared, so the Artist page and the Releases list have it too; measured in Chromium at 390 px, the sort and filter texts start equally far in on the Library, an Artist page and a Releases list. Beside each other, pixel rounding can still put them 1 px apart. Firefox and Safari were not checked.

Tests seen failing: in `tests/collection-controls-browser.app.test.ts`, the Format label at 186.8 px against 179.2 for the others, and the sort text starting further in than the filter text; in `tests/collection-cards-browser.app.test.ts`, 12 of 24 Edition lines ending in the dot at both 1280 and 390 px.

Screenshots from the demo:

- Library: [1280](../screenshots/22-09/22-09-library-1280.png), [390](../screenshots/22-09/22-09-library-390.png)
- Wishlist: [1280](../screenshots/22-09/22-09-wishlist-1280.png), [390](../screenshots/22-09/22-09-wishlist-390.png)
