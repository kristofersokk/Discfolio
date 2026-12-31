# 03: Drop the disc count of digital Releases

**Type:** implementation

**What to build:** A Release whose Discs are all digital shows no disc count, Release rows name their country instead of its code, and the "Editions" heading gets more room above its cards. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A digital Release with one or several Discs shows no disc count and names its format once, in the Releases list and in the Library dialog's exact Releases.
- [ ] CD, vinyl and mixed Releases, such as CD with a digital Disc, show what they did before. A Release without known Discs still says so.
- [ ] A Release row, in the Releases list and in the Library dialog's exact Releases, shows the country's English name, such as "United Kingdom" instead of "GB", with "Europe" and "Worldwide" as before. The names are those the Country filter uses (`countryName` in `release-region.ts`), and an unknown code stays as it is.
- [ ] The row of a Release of several countries, in both lists, shows the first and a count of the others, such as "United Kingdom +2". All of them are named in a bubble on hover, keyboard focus and tap, which a tap elsewhere closes, and to screen readers, as the [Answer of 01](./01-choose-the-release-filters.md#answer) describes.
- [ ] The distance between the "Editions" heading and the cards matches that of the other section headings on the Album page, also while loading and at 390 wide.
