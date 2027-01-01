# 01: Choose the Artist page layout

**Type:** design

**What to build:** Choose with the user the Artist page's two cards. The Artist card starts from the Album page's top card: the image with its credit on the left, and the name with the three-dot menu, type and country, and the description with "Read more" and its Wikipedia credit on the right. The second card holds the discography with its filter and sort. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Two candidates are shown as real screenshots, at desktop width first, then at phone width for the chosen one.
- [x] The round covers an Artist with a long description, open and shortened, one without a description, one without an image, and the loading page.
- [x] No candidate nests thin borders: the Album cards are outlined, so the discography's card is not, or they lose theirs.
- [x] The choice, with the length of the shortened text and the wording of the credit, is recorded in the Answer, and the prototypes are deleted.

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

## Choices so far

Round 1, 2026-12-31:

- **Artist card:** candidate A: the Album page's top card with a 15rem image and its credit on the left; the name with the menu, the details and the description on the right. The description is cut off after 4 lines, with a "Read more" link and under it "Text from Wikipedia · CC BY-SA 4.0".
- **Image credit:** at least 20% smaller than today's 12.8px, with a contrast of at least 4.5:1.
- **Read more and Show less:** open and close with an animation, but not with `prefers-reduced-motion`.
- **Discography card:** as candidate B: outlined, with filled Album cards without an outline, in 3 columns at 1280.
- **Artist without an image:** candidate A: the placeholder keeps the image column.

## Answer

The user approved round 2 on 2026-12-31, with one change: the description's credit is 10px too. The [spec](../spec.md) still holds; this is how the page looks. The back link stays above the cards, and filter, sort, menu and Album cards keep their behaviour.

**The pictures' content is mostly made up.** Both descriptions are text written for the prototype, not taken from Wikipedia. Five of RAYE's six Albums are invented, with other Albums' covers and "In Library" badges. The very long name, details and image credit are invented too.

### Artist card

- The Album page's top card (`album-hero`: outline, gradient and padding), 1.5rem above the discography card. The image is 15rem square on the left with its credit under it; the name with the three-dot menu at its right, the details and the description are on the right. Everything is aligned to the top, also with the description opened.
- **Stacking:** when the card itself is up to 39.5rem wide, the image stands above the text, at most 14rem wide. That is how it looks at 768 and 390.
- **Image credit:** "<author> · Wikimedia Commons · <licence>", 10px (0.625rem), down from 12.8px, in muted text: 5.71:1 at the lightest point of the gradient and 7.73:1 at its plain end.
- **Description:** cut off after **4 lines**, ending in "…". Opened, it shows the whole text in its paragraphs.
- **"Read more" and "Show less":** a text link (`link` button) under the text, shown only when the text is cut off, with `aria-expanded`. The label changes at once, and the text's height grows or shrinks over 250ms (`ease`), moving what is below. With `prefers-reduced-motion` it changes at once.
- **Description credit:** "Text from Wikipedia · CC BY-SA 4.0", 10px, muted, on its own line under the link, with "Wikipedia" and "CC BY-SA 4.0" as links. Without a description there is no text, credit or space for them.
- **No image:** the placeholder keeps the image's place, in the page colour.
- **Image loading and failed:** a Skeleton, or "Artist image could not be loaded." with a filled "Retry Artist image", in the image's square.
- **Known only from saved Albums:** image, name and menu, without details or description.
- **Could not be loaded** (no name): no Artist card.

### Discography card

- Outlined (1px border, 0.9rem corners, no fill), padded 1.5rem by 2rem, and 1rem in windows under 48rem. It holds the "Discography" heading, the status line, filter and sort, errors, the Albums and "No albums match this filter.".
- Album cards are filled with the surface colour and have no outline; hover and focus keep the gold outline.
- **Columns:** at least 16rem each: 3 at 1280, 1 at 768 and at 390.
- Every Retry button inside the two cards is `filled`, because an outline there would nest borders.

### Loading

The Artist card has Skeletons for the image, the name, the details and 4 lines of text. The discography card has the real filter and sort and six Album card Skeletons with square 5rem artwork. No Skeleton stands for the status line, which is only announced while loading.

### Pictures of the final states

| State                              | 1280                                                             | 768                                                       | 390                                                            |
| ---------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------- |
| Long description, shortened        | [1280](../screenshots/42-01/description-shortened-1280.png)      | [768](../screenshots/42-01/description-shortened-768.png) | [390](../screenshots/42-01/description-shortened-390.png)      |
| Description opened                 | [1280](../screenshots/42-01/description-opened-1280.png)         | [768](../screenshots/42-01/description-opened-768.png)    | [390](../screenshots/42-01/description-opened-390.png)         |
| Short description, no "Read more"  | [1280](../screenshots/42-01/description-short-1280.png)          | [768](../screenshots/42-01/description-short-768.png)     | [390](../screenshots/42-01/description-short-390.png)          |
| No description                     | [1280](../screenshots/42-01/no-description-1280.png)             | [768](../screenshots/42-01/no-description-768.png)        | [390](../screenshots/42-01/no-description-390.png)             |
| Loading                            | [1280](../screenshots/42-01/page-loading-1280.png)               | [768](../screenshots/42-01/page-loading-768.png)          | [390](../screenshots/42-01/page-loading-390.png)               |
| No image                           | [1280](../screenshots/42-01/no-image-1280.png)                   | [768](../screenshots/42-01/no-image-768.png)              | [390](../screenshots/42-01/no-image-390.png)                   |
| Image loading                      | [1280](../screenshots/42-01/image-loading-1280.png)              | [768](../screenshots/42-01/image-loading-768.png)         | [390](../screenshots/42-01/image-loading-390.png)              |
| Image failed                       | [1280](../screenshots/42-01/image-failed-1280.png)               | [768](../screenshots/42-01/image-failed-768.png)          | [390](../screenshots/42-01/image-failed-390.png)               |
| Very long name, details and credit | [1280](../screenshots/42-01/long-texts-1280.png)                 | [768](../screenshots/42-01/long-texts-768.png)            | [390](../screenshots/42-01/long-texts-390.png)                 |
| Known only from saved Albums       | [1280](../screenshots/42-01/saved-albums-only-1280.png)          | [768](../screenshots/42-01/saved-albums-only-768.png)     | [390](../screenshots/42-01/saved-albums-only-390.png)          |
| Could not be loaded                | [1280](../screenshots/42-01/artist-not-loaded-1280.png)          | [768](../screenshots/42-01/artist-not-loaded-768.png)     | [390](../screenshots/42-01/artist-not-loaded-390.png)          |
| Refreshing                         | [1280](../screenshots/42-01/discography-refreshing-1280.png)     | as 390                                                    | [390](../screenshots/42-01/discography-refreshing-390.png)     |
| Status line: an Album was lost     | [1280](../screenshots/42-01/discography-album-lost-1280.png)     | as 390                                                    | [390](../screenshots/42-01/discography-album-lost-390.png)     |
| A request failed partway           | [1280](../screenshots/42-01/discography-request-failed-1280.png) | as 390                                                    | [390](../screenshots/42-01/discography-request-failed-390.png) |
| No Albums                          | [1280](../screenshots/42-01/discography-no-albums-1280.png)      | as 390                                                    | [390](../screenshots/42-01/discography-no-albums-390.png)      |
| Filter without a match             | [1280](../screenshots/42-01/discography-no-match-1280.png)       | as 390                                                    | [390](../screenshots/42-01/discography-no-match-390.png)       |

### Not shown

- An invalid Artist ID, which does not change.
- "Retry eligibility" and "Retry saved albums": the same filled button under the message as the other errors.
- The open menu and the metadata dialog, which do not change.
- "Read more" and "Show less" in motion, and hover and focus states.
- Widths other than 1280, 768 and 390.

### For 03 and 04 to check

- 1280 wide with 32px root text, and 200% zoom. The 10px credits follow the root text size.
- Keyboard use: focus order (menu, "Read more", credit links, filter, sort, Albums), a visible focus indicator, and focus after each Retry, also the image's.
- "Read more" and "Show less" with a screen reader, and a window resized while the text is open or cut off.
- 04: "Read more" must appear and disappear as the card's width changes.
- Returning from an Album still restores the scroll position, now that the card's height can differ.

### Fixed on the way

The full check failed on two faults that are not this ticket's. Both were fixed with 41/01's commits, so that the two epics merge alike:

- The Windows process list is read as UTF-8 (`scripts/processes.mjs`, from 3b8926f), which adds a test to `tests/processes.test.ts`. Before it, demo record, worktree cleaning and ticket landing tests failed with `SyntaxError: Expected ',' or '}' after property value in JSON`, while another shell's command line held a typographic quote.
- Three assertions in `tests/worktree-clean.test.ts` match the worktree list by branch, such as `[9/01-t1]`, instead of `t1`, `t6` or `t19` anywhere in it (from ff948b7). The random name of the temporary main folder could hold `t1`, which failed the test. Each is weaker than before in one way: a listing of the folder without that branch checked out no longer fails it.
