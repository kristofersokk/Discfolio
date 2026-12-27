# 03: Show which Releases the collector moved

**Type:** design

**What to build:** The work of [12/06](../../12-releases-list-and-shared-format-selector/issues/06-show-which-releases-the-collector-moved.md). Release rows in the grouped Releases list show a marker when the collector moved the Release to its Edition (ADR 0002), with accessible text such as "moved here by you". Choose the design with the user in a design round (one idea: a small "Moved" tag beside the Release title), then build it.

**Blocked by:** None

**Status:** resolved

- [x] The chosen design's screenshots at 1280 and 390 wide are attached to the Answer.
- [x] A browser test finds the marker by its accessible name on a moved Release and not on others.

## Answer

The user chose candidate B (2026-12-27): an arrow and "Moved here by you" on a line of its own under the date. The text is visible, so screen readers read the same words, and the arrow is hidden from them.

It shows only for a Release that the collector moved to the Edition it is listed under. A move that waits in another Album (24/17) does not count, as the API already leaves it out of `editionMoved` (`tests/release-album-move.test.ts`), and undoing the move removes the line.

At 320 wide the text takes two lines, with the arrow level with the first.

Demo: Gimme Some Truth., linked from `/demo` as "Release you moved", has its Blu-ray set moved to an Edition made by hand.

Seen failing first: `tests/releases-list-browser.app.test.ts` timed out waiting for "Moved here by you"; `tests/demo-derived-editions.test.ts` found one Unknown edition with both Releases instead of the collector's Edition; `tests/demo-page-browser.app.test.ts` found 12 links instead of 13.

Undoing a move leaves the focus on the page's body, as it did before: [06](./06-keep-the-focus-after-undoing-a-move.md).

Screenshots from the demo: [1280](../screenshots/23-03/23-03-moved-1280.png), [390](../screenshots/23-03/23-03-moved-390.png), [320](../screenshots/23-03/23-03-moved-320.png)
