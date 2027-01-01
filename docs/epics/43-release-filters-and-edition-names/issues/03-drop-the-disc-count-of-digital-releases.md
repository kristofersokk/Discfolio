# 03: Drop the disc count of digital Releases

**Type:** implementation

**What to build:** A Release whose Discs are all digital shows no disc count, Release rows name their country instead of its code, and the "Editions" heading gets more room above its cards. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A digital Release with one or several Discs shows no disc count and names its format once, in the Releases list and in the Library dialog's exact Releases.
- [x] CD, vinyl and mixed Releases, such as CD with a digital Disc, show what they did before. A Release without known Discs still says so.
- [x] A Release row, in the Releases list and in the Library dialog's exact Releases, shows the country's English name, such as "United Kingdom" instead of "GB", with "Europe" and "Worldwide" as before. The names are those the Country filter uses (`countryName` in `release-region.ts`), and an unknown code stays as it is.
- [x] The row of a Release of several countries, in both lists, shows the first and a count of the others, such as "United Kingdom +2". All of them are named in a bubble on hover, keyboard focus and tap, which a tap elsewhere closes, and to screen readers, as the [Answer of 01](./01-choose-the-release-filters.md#answer) describes.
- [x] The distance between the "Editions" heading and the cards matches that of the other section headings on the Album page, also while loading and at 390 wide.

## Answer

- **Discs:** a Release whose Discs are all digital has no disc count chip, and one format chip, such as "Digital Media". A digital Release without known Discs still says "Unknown". `releaseDiscCount` in `release-presentation.ts` gives the count, `'digital'` or null, for the filters of [05](./05-filter-releases-by-their-details.md) too.
- **Countries:** `releaseCountryNames` in `release-region.ts` names all the countries of a Release, its own first, each once. The row and the filter of 05 share it.
- **Former countries:** `countryName` called the Soviet Union "Russia" and Yugoslavia "Serbia", and had no name for Czechoslovakia and East Germany, because that is what `Intl` gives for MusicBrainz's codes. Rows that name countries would have said so, so `countryName` now has these six names itself: Soviet Union, Yugoslavia, Serbia & Montenegro, Czechoslovakia, East Germany and Netherlands Antilles. An Edition told apart by such a country gets the right name when its Editions are next derived.
- **Bubble:** the shared `Tooltip` has an option, `opensOnPress`, instead of a second component. It opens on a tap too, stays until a tap elsewhere, and takes Escape before the dialog around it. The tooltip stays hidden from assistive technology, as the name of "+N" says the same: "and Germany, United States". It is in the gallery.
- A `Tooltip` that `wraps` no longer gets wider than the screen with enlarged text.
- **Heading:** the cards are 16px below "Editions", as the Format tabs are below "Releases", also while loading.
- The text field of the list, which 05 removes, finds a country by its name until then.
- The demo's United Kingdom Release of "No Jacket Required" has two made-up countries more.

Pictures, from the demo:

- one country: [1280 wide](../screenshots/43-03/row-one-country-1280.png), [390 wide](../screenshots/43-03/row-one-country-390.png);
- several: [1280 wide](../screenshots/43-03/row-countries-1280.png), [390 wide](../screenshots/43-03/row-countries-390.png);
- the bubble: [1280 wide](../screenshots/43-03/row-countries-bubble-1280.png), [390 wide](../screenshots/43-03/row-countries-bubble-390.png), and in the Library dialog [1280 wide](../screenshots/43-03/library-dialog-1280.png), [390 wide](../screenshots/43-03/library-dialog-390.png);
- the "Editions" heading: [1280 wide](../screenshots/43-03/editions-heading-1280.png), [390 wide](../screenshots/43-03/editions-heading-390.png).

**Seen failing first:**

- `release-order.test.ts`: the digital Release had a count of 1 instead of `'digital'`; the names gave "GB"; the text field found nothing for "united kingdom"; former countries gave "Russia", "Serbia", "XC", "XG" and "Curaçao".
- `release-countries-browser.app.test.ts` (new): no row had "United Kingdom". Later, with the first build of the bubble: Escape closed the Library dialog with it, a tap in the dialog opened it only for a moment, and with 32px root text it left the screen.
- `releases-loading-browser.app.test.ts`: 0 px below "Editions". The Releases' distance was read as 40 then, because the note on an incomplete catalog was between; the test now waits for the note to go.

**Changed tests:** none removed or weakened. `release-discovery-browser.app.test.ts` expects "Europe +1" instead of "Europe", as its Release has two countries.

**Not verified:** nothing was tried with a real screen reader or a real phone; taps were Playwright's touch emulation in Chromium.

**Changed after the review of the epic:** Node and Chromium have different names for Hong Kong, Macao, Palestine and the Falkland Islands, such as "Hong Kong SAR China" and "Hong Kong", so an Edition's name could differ from its Release rows and the filter. `countryName` has these four names itself too. All other two-letter codes were compared and have the same name in Node 26.15.1 and the tests' Chromium 160. **Seen failing first:** `release-order.test.ts` got "Hong Kong SAR China", "Macao SAR China" and "Palestinian Territories"; the Falkland Islands differ only in Chromium.
