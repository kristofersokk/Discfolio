# 01: Choose the Release filters

**Type:** design

**What to build:** Choose with the user how the filters for Packaging, disc count, track count and country look beside the Format tabs, how chosen values show and are cleared, and how "Unknown", no Packaging and a digital Release without a disc count are worded. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Two candidates are shown as real screenshots, at desktop width first, then at phone width for the chosen one.
- [x] The round covers an Album with all four filters and many countries, one with a single filter, and filters that leave no Release.
- [x] The choice, with its wording, is recorded in the Answer, and the prototypes are deleted.

## Where the filters appear

**Places:** only the Releases section of the Album page (`catalog-releases.tsx`), under the Format tabs, where the text field and the sort are now (`.release-list-controls`). The same section also covers: Releases still loading (the values grow as pages arrive, with the skeleton below), the incomplete-catalog note above the tabs, and the message when no Release is left. The collection dialog's Release picker and the discography, Library and Wishlist pages do not change.

The country names also show in the Release rows of this list and of the Library dialog's exact Releases, which share their details line.

**Widths where the layout differs:**

- 48rem (768px) and wider: the app has its sidebar layout; narrower, the phone and tablet layout.
- The controls wrap by their own width (columns of at least 14rem).
- The list below changes at a list width of 34.95rem (559px), and again at 16.5rem (264px).
- The Format tabs scroll sideways where they do not fit.

**Sizes:** today's controls are 2.75rem (44px) high with a label above, in one row with 0.75rem gaps and 1rem above and below.

**Longest texts:**

- Format tabs: All, Vinyl, CD, Digital, Cassette, Unknown.
- Country: an English region name, such as "South Georgia & South Sandwich Islands" or "St. Vincent & Grenadines", besides "Europe", "Worldwide" and "Unknown". A much reissued Album has dozens.
- Packaging: MusicBrainz's names, such as "Cardboard/Paper Sleeve", "Super Jewel Box" or "Discbox Slider", besides no Packaging and "Unknown".
- Disc count: from "1 disc" to about "100 discs", besides "Unknown" and digital Releases, which have none.
- Track count: from "1 track" to several hundred; a much reissued Album has dozens of different counts.

## Answer

Chosen by the user in three rounds: one dropdown per filter, then the bar with counts from one variant and the chip list from another, then those combined, with the phone's bar and a greyed-out "Clear". The pictures show the final states of a throwaway prototype, which is deleted.

### The bar

- One bordered bar, in the look of the Format tabs, with a button for each filter: "Packaging", "Discs", "Tracks", "Country", in that order. A button has no icon.
- It stands to the right of the Format tabs where both fit on one row, and otherwise on the row below, at the left: [1280 wide](../screenshots/43-01/bar-nothing-1280.png), [768 wide](../screenshots/43-01/bar-nothing-768.png).
- On a phone, below 30rem (480px), it is one line across the page, without chevrons: [390 wide](../screenshots/43-01/bar-nothing-390.png), [360 wide](../screenshots/43-01/bar-nothing-360.png). Below 23rem (368px) the buttons have less padding (0.375rem instead of 0.5rem), so that it fits at 360. The page never scrolls sideways.
- Targets measured in the prototype: the filter buttons are 38px high and at least 48px wide, and "Clear" is 51 by 36px.
- A button with chosen values is tinted gold and shows their number, up to two digits: [1280 wide](../screenshots/43-01/bar-chosen-1280.png), [768 wide](../screenshots/43-01/bar-chosen-768.png), [390 wide](../screenshots/43-01/bar-chosen-390.png), [360 wide](../screenshots/43-01/bar-chosen-360.png), [two digits at 1280](../screenshots/43-01/bar-two-digits-1280.png), [two digits at 360](../screenshots/43-01/bar-two-digits-360.png). The number is in a gold circle where the chevron was; on a phone it sits on the button's top right corner.
- The names of the chosen values show only in the open list.
- "Clear" always stands at the end of the bar, as a link. It clears every filter and leaves the Format tab. With nothing to clear it is greyed out (40% opacity).
- **Width:** it does not depend on what is chosen. The number takes the same 1.25rem slot as the chevron (on a phone it takes no room), and "Clear" is always there. So choosing the first value never moves the bar to another row. Measured with nothing and with many values chosen: 426px at 1280, 424px at 768, 350px at 390 and 320px at 360.
- **Screen readers:** a button is named "Country", or "Country, 3 chosen". "Clear" is named "Clear filters", and is announced as unavailable while greyed out (`aria-disabled`, so it keeps the focus after a press).
- **When it shows:** a filter appears only when the Album's Releases differ in its detail, and the bar only when at least one does: [a single filter](../screenshots/43-01/single-filter-1280.png). While the first Releases load there is no bar ([loading](../screenshots/43-01/loading-1280.png)), so it appears above the list once they differ. The note on an incomplete catalog stays above the tabs ([incomplete](../screenshots/43-01/incomplete-1280.png)).

### The list of a filter

- A popover below its button, left edges aligned, that opens above where there is no room below: [Country](../screenshots/43-01/list-country-1280.png), [Packaging](../screenshots/43-01/list-packaging-1280.png), [Discs](../screenshots/43-01/list-discs-1280.png), [Tracks](../screenshots/43-01/list-tracks-1280.png); on a phone [below](../screenshots/43-01/list-phone-below-390.png) and [above](../screenshots/43-01/list-phone-above-390.png) the button.
- From the top: the title with its icon (a box for "Packaging", a disc for "Discs", music notes for "Tracks", a globe for "Country"), the search field, the values as chips, then "Clear" at the left and "Done" at the right.
- A chip reads its value and then the number of the Album's Releases with it, whatever the other filters and the tab say. A chosen chip is gold with "✓". The mark sits in the chip's padding, so no chip moves or changes size.
- Values: the Packaging's name, such as "Jewel Case", and "No packaging"; "1 disc", "2 discs" and "Digital (no disc count)"; "1 track", "10 tracks"; the country's English name, with "Europe" and "Worldwide"; and "Unknown".
- **Order:** most common first, counted over all the Album's Releases; equal counts go A to Z, or by number. "Digital (no disc count)", "No packaging" and "Unknown" stay last, whatever their counts. Chosen values stay in place.
- **Search field:** only when the filter has more than 10 values. It finds a part of a value's text, ignoring case, and empties when the list closes. Its placeholder and name are "Find packaging", "Find a disc count", "Find a track count" or "Find a country".
- **No match:** [a sentence](../screenshots/43-01/list-no-match-1280.png) takes the chips' place: "No country matches “zz”.", and for the others "No packaging matches …", "No disc count matches …" and "No track count matches …".
- A choice applies at once. "Done" only closes the list. The list's "Clear" clears that filter and shows only when it has chosen values.
- Size: 27rem wide with more than 10 values, else 19rem, and never wider than the screen allows. The chips take at most 16.25rem and then scroll, which cuts a row in half so that it shows.
- Collision padding: 12px at the top and sides, and at the bottom 12px, or on a phone the room the bottom navigation takes up plus 8px.
- Opening and closing fades and grows from 95% over 150ms; with reduced motion it does neither.

### No Release left

"No Releases match these filters." and a "Clear filters" button, which leaves the Format tab. The bar's "Clear" works beside it: [1280 wide](../screenshots/43-01/none-left-1280.png), [360 wide](../screenshots/43-01/none-left-360.png).

### Release rows and the countries bubble

- A row names its country in English, as the filter does. With several countries it shows the Release's first, then "+N" for the others, such as "St. Vincent & Grenadines +5": [longest name at 1280](../screenshots/43-01/row-longest-name-1280.png), [at 390](../screenshots/43-01/row-longest-name-390.png).
- "+N" has a dotted underline and a target larger than its text. Hover or keyboard focus on a desktop, or a tap on a phone, opens a bubble that names all the countries, the first included, separated by commas; leaving it, or a tap elsewhere, closes it: [hover](../screenshots/43-01/row-countries-bubble-1280.png), [tap](../screenshots/43-01/row-countries-bubble-390.png).
- Screen readers hear all the countries: "+N" is named "and …" followed by the others.
- The shared `Tooltip` does not do this: it is hidden from assistive technology and does not open on a tap.
- The **Library dialog's exact Releases** show the same line, so they change the same way; they have no filters: [1280 wide](../screenshots/43-01/library-dialog-1280.png), [390 wide](../screenshots/43-01/library-dialog-390.png). Both changes to rows are [03](./03-drop-the-disc-count-of-digital-releases.md).

### Made-up data in the pictures

The Album is the demo's "No Jacket Required". The Packaging, disc counts, track counts and countries of its Releases are made up, as are the 54 Releases behind the dozens of track counts, the data with a single filter, and the extra countries in the Library dialog. The loading and incomplete states were forced. So an Edition header can disagree with its rows. Digital Releases still show a disc count, which 03 removes.

### Not shown, and left to check

- Keyboard use in the lists, such as moving between chips, and where the focus goes when a list opens and closes. The prototype did not move the focus into the search field. (05; the "+N" bubble, 03.)
- Screen readers: the names above are the intent, and nothing was tried with one. (05 and 03.)
- 32px root text and 200% zoom, where the bar and the lists were not looked at; widths below 360px. (05; the rows, 03.)
- Whether the countries bubble stays above the phone's bottom navigation. (03.)
- Contrast, hover and focus states, and the animation itself, which still pictures do not show. (05 and 03.)
- What the list says when the Format tab alone leaves no Release and no filter is chosen. The design does not cover it; today's message, such as "No Cassette Releases.", fits. (05.)
- The bar while further pages of Releases load, when values and counts grow. (05.)
