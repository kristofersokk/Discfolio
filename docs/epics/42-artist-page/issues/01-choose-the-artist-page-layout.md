# 01: Choose the Artist page layout

**Type:** design

**What to build:** Choose with the user the Artist page's two cards. The Artist card starts from the Album page's top card: the image with its credit on the left, and the name with the three-dot menu, type and country, and the description with "Read more" and its Wikipedia credit on the right. The second card holds the discography with its filter and sort. See the [spec](../spec.md).

**Blocked by:** None

**Status:** claimed

- [ ] Two candidates are shown as real screenshots, at desktop width first, then at phone width for the chosen one.
- [ ] The round covers an Artist with a long description, open and shortened, one without a description, one without an image, and the loading page.
- [ ] No candidate nests thin borders: the Album cards are outlined, so the discography's card is not, or they lose theirs.
- [ ] The choice, with the length of the shortened text and the wording of the credit, is recorded in the Answer, and the prototypes are deleted.

## Places, widths, sizes and longest texts

**Places.** Only the Artist page, `/artists/[id]` (`ArtistDiscography`, with `ArtistImage`, `ArtistPortrait` and `BrowseCardSkeletons`; the last is also used by search, which does not change). Its states:

- loading (nothing known yet), loading the discography after the name, and refreshing;
- the description shortened, opened, short enough to need no "Read more", and absent;
- the image loading, shown, missing, and failed with "Retry Artist image";
- an Artist known only from saved Albums (name and menu, no details), one that could not be loaded (no name, no image, error and Retry), and an invalid ID (unchanged);
- in the discography card: the status line when shown, errors with Retry, no Albums, and a filter with no match.

**Widths** where the layout differs:

- window under 48rem: no sidebar, bottom bar, 1.25rem page padding;
- window from 48rem: sidebar, 3rem page padding, content at most 75rem;
- window up to 42rem: filter and sort in one column;
- Album cards: a grid of columns at least 19rem wide;
- the Album page's top card, the starting point, stacks when it is up to 39.5rem wide.

**Sizes today.** Image square, at most 20rem, with a 0.8rem credit under it; name 2 to 3rem; details and status in muted body text; Album card artwork 5rem.

**Longest texts.** None of these has a length limit in the app, so all wrap:

- Artist name, such as "The Presidents of the United States of America";
- details: disambiguation (a sentence), type (longest "Orchestra" or "Character") and country code, joined with " · ";
- image credit: author (can be a sentence with a name and site), "Wikimedia Commons" and the licence;
- description: a whole Wikipedia introduction, up to about 4 or 5 paragraphs (3,000 characters or more);
- description credit: "Wikipedia" and "CC BY-SA 4.0" in one line of fixed wording;
- errors: "Artist image could not be loaded." and the discography's error messages.
