# 05: Filter Releases by their details

**Type:** implementation

**What to build:** Filters for Packaging, disc count, track count and country replace the text field and the sort of the Releases list, in the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 03

**Status:** resolved

- [x] A filter appears only when the Album's Releases differ in its detail, and stays while it is used or while more Releases load.
- [x] Several values of one filter show the Releases of each. Different filters and the Format tab all have to match.
- [x] Releases with an unknown detail are under "Unknown", apart from those without Packaging and from digital ones without a disc count. A Release of several countries is found under each.
- [x] The Releases are always newest first. The text field, the sort and their code are gone from this list, while other pages keep theirs.
- [x] When no Release matches, the list says so and offers to clear the filters.
- [x] The number of Releases shown is announced after a change, and the filters work by keyboard and at 390 wide.
- [x] The bar, its counts, "Clear", the list of each filter and the wording are those of the [Answer of 01](./01-choose-the-release-filters.md#answer).
- [x] The bar's width does not change when values are chosen. At 1280 wide it stands beside the Format tabs, and at 390 and 360 wide it is one line without sideways scrolling, with targets of at least 24 by 24 px.
- [x] An open list stays inside the screen and above the phone's bottom navigation.
- [x] A filter with more than 10 values has a search field, and its values stand most common first, with "Digital (no disc count)", "No packaging" and "Unknown" last.
- [x] Opening and closing a list is animated, except with reduced motion.
- [x] The checks that the Answer of 01 leaves to this ticket are done: keyboard use and focus in the lists, screen readers, and 32px root text.
- [x] The user guide describes the filters.

## Answer

Built as the [Answer of 01](./01-choose-the-release-filters.md#answer) describes, with the demo's real data.

- **Logic:** `release-filters.ts` gives a filter's values with their counts, whether the Releases differ in a detail, and the Releases that match, newest first. Values are known by their text, so two codes with one name are one value.
- **UI:** the bar, the list and the messages are files of their own (`release-filter-bar.tsx`, `release-filter-list.tsx`, `shown-releases.tsx`). The popover and the chips are now shared with the wish popover, as `PopoverPanel` and `ChoiceChip`, which are in the gallery. The wish popover looks and works as before.
- **When a filter shows:** the Releases differ when a value leaves some of them out. So two Releases of the same two countries have no Country filter. A chosen value that no Release has any more stays in the list with 0, so that it can be let go.
- **Keyboard:** the chips are one Tab stop, with the arrow, Home and End keys between them, so "Done" is near. An opened list has the focus in its search field or on its first chip, and returns it to its button. After a tap the list itself has it, so that no keyboard opens over it. The list's "Clear" passes the focus to "Done", and "Clear filters" under the message passes it to the Releases.
- **Announcements:** "3 Releases shown." or the message after each change of the filters or the Format tab, also when the number stays the same.
- **Format tab alone:** the message stays as it was, such as "No Cassette Releases.", without a button.
- **Searching in a list above its button:** it keeps its height, as the field would otherwise move with every letter.

Pictures, from the demo:

- the bar: [1280 wide](../screenshots/43-05/bar-1280.png), [390 wide](../screenshots/43-05/bar-390.png), [360 wide](../screenshots/43-05/bar-360.png);
- with values chosen: [1280 wide](../screenshots/43-05/bar-chosen-1280.png), [390 wide](../screenshots/43-05/bar-chosen-390.png);
- an open list: [1280 wide](../screenshots/43-05/list-packaging-1280.png), [390 wide](../screenshots/43-05/list-packaging-390.png), and with values chosen [1280 wide](../screenshots/43-05/list-chosen-1280.png), [390 wide](../screenshots/43-05/list-chosen-390.png);
- with the search field, with countries made up for it: [1280 wide](../screenshots/43-05/list-search-1280.png), [390 wide](../screenshots/43-05/list-search-390.png), and without a match [1280 wide](../screenshots/43-05/list-no-match-1280.png), [390 wide](../screenshots/43-05/list-no-match-390.png);
- no Release left: [1280 wide](../screenshots/43-05/none-left-1280.png), [390 wide](../screenshots/43-05/none-left-390.png).

**Different from the pictures of 01:**

- Those show an Arial-like font, and the app has Inter, which is wider. The buttons have the regular weight and no invisible border, and the smaller padding starts below 24rem (384px) instead of 23rem, as the bar would break at 375. Between 48 and 50rem the padding and the gaps are smaller too, for the room that a scrollbar takes. The bar is 430px wide at 1280, 402px at 768, 350px at 390 and 320px at 360. At 360 it has 5.5px to spare, and at 390 15.5px.
- The search field has the focus ring when its list opens, and the browser's own "×" once it has text. On touch screens its text is 16px instead of 14px, as a phone zooms in on smaller text.
- Chips that are cut off end 6px above "Done" instead of 12px, which is room for their focus ring.
- At 320 wide, or with 32px root text, the bar breaks into lines instead of leaving the page.

**Seen failing first:** `release-filters.test.ts` (new), all six tests, on functions that returned nothing or every Release unsorted. `release-filters-browser.app.test.ts` (new), all five tests, with the former list: no group "Release filters" was found.

**Removed or weakened tests**, all because the text field and the sort are gone:

- `release-order.test.ts`: "release filters match title, country, or date and sort titles alphabetically" and "region filters accept the names of countries and their original codes" are removed. "release browsing defaults to newest dates and keeps unknown dates last" moved to `release-filters.test.ts`.
- `releases-list-browser.app.test.ts`: the steps for the text field's row, its search for "1985", the sort by title, and the messages with the text that was searched are removed. The message "No Cassette Releases." is now found as an announcement in the page, not as visible text.
- `release-discovery-browser.app.test.ts`: the steps that searched by country name, code, date and title and sorted by title now choose Countries and a Packaging.
- `album-phone-layout-browser.app.test.ts` compares the panels' edges with the new row of controls instead of the former one.

**Not verified:** nothing was tried with a real screen reader or phone; names, focus and announcements were checked in the page, and taps were Playwright's touch emulation. The browser tests were not run on Linux, because WSL did not respond that day.

**Changed after the review of the epic**

- Up and Down go to the previous and next chip too, from the last to the first and back, without scrolling the page. Before, only Left and Right did, though the chips wrap into rows.
- The popover panel's option for its distance from the button is gone, as nothing used it.

**Seen failing first:** `release-filters-browser.app.test.ts`: after Down the focus was still on the first chip.

**Changed tests:** none removed or weakened. Two tests of that file measured the list before its opening animation had started, and failed in some runs. They wait for the start now.
