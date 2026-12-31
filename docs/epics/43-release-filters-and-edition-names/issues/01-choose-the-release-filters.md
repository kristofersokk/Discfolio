# 01: Choose the Release filters

**Type:** design

**What to build:** Choose with the user how the filters for Packaging, disc count, track count and country look beside the Format tabs, how chosen values show and are cleared, and how "Unknown", no Packaging and a digital Release without a disc count are worded. See the [spec](../spec.md).

**Blocked by:** None

**Status:** claimed

- [ ] Two candidates are shown as real screenshots, at desktop width first, then at phone width for the chosen one.
- [ ] The round covers an Album with all four filters and many countries, one with a single filter, and filters that leave no Release.
- [ ] The choice, with its wording, is recorded in the Answer, and the prototypes are deleted.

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

## Choices so far

Round 1, chosen by the user:

- A dropdown for each filter, each value with its number of Releases, worded "Unknown", "No packaging" and "Digital (no disc count)".
- "Clear filters" leaves the Format tab as it is.
- The Tracks filter lists exact counts, also when there are many, and scrolls.
- Release rows show country names instead of codes, the same names as the filter's ([03](./03-drop-the-disc-count-of-digital-releases.md)).
- Opening and closing is animated, except with reduced motion.

Round 2, chosen by the user, for one combined design:

- Closed buttons in one joined bar beside the Format tabs, on a second row where there is no room.
- Chosen values show as a count on the button, such as "Country 3", with "Clear" at the end of the bar.
- The open list has a title with an icon, chips that are gold with a check mark when chosen, "Clear" and "Done".
- A search field above 10 values. The most common values stand first, also track counts, and equal counts go in A to Z or numeric order. Chosen values stay in place.
- A Release row of several countries shows the first and a count of the others, such as "United Kingdom +2" ([03](./03-drop-the-disc-count-of-digital-releases.md)).
