# 03: Put the Artist and discography in cards

**Type:** implementation

**What to build:** The Artist page in the layout chosen in 01, without the description, which 04 adds. The Skeleton above the filter goes. See the [spec](../spec.md).

**Blocked by:** 01, 02

**Status:** resolved

- [x] The Artist card holds the image with its credit, the name, the three-dot menu and the details, and the second card holds the discography, as chosen in 01.
- [x] An Artist without an image, one known only from saved Albums and one that could not be loaded have a fitting layout.
- [x] While loading, Skeletons have the layout of what they stand for, and none stands for the status line. Loading is still announced, and messages and Retry work as before, focus included.
- [x] Nothing breaks or scrolls sideways at 390, 768 and 1280 wide, or at 1280 wide with 32px root text. The card follows its own width, not the window's.
- [x] Returning from an Album still restores the scroll position.
- [x] The Album card Skeletons have square artwork of the cards' real size (5rem), here and on the Search page. Today they are wider, because `.browse-results .album-card > span { flex: 1 1 5rem }` in `src/app/globals.css` also matches the artwork Skeleton, which is a `span`, and outweighs `.browse-art-skeleton`'s `flex: 0 0 auto`.

## Answer

The page has the two cards of [01](./01-choose-the-artist-page-layout.md). The Artist card is a component of its own, `src/app/artists/[id]/artist-card.tsx`, on the Album page's `album-hero` styles. The loading, storing, focus and scroll code did not change.

### Pictures

The Artist image is cut from 01's picture and the Albums are made up, because the cover service could not be reached. The covers show the placeholder for the same reason.

| State                                               | Pictures                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Loaded                                              | [1280](../screenshots/42-03/loaded-1280.png), [768](../screenshots/42-03/loaded-768.png), [390](../screenshots/42-03/loaded-390.png) |
| Loading                                             | [1280](../screenshots/42-03/page-loading-1280.png), [390](../screenshots/42-03/page-loading-390.png)                                 |
| Every error of the discography card, image loading  | [1280](../screenshots/42-03/errors-1280.png)                                                                                         |
| 32px root text                                      | [1280](../screenshots/42-03/loaded-1280-32px.png)                                                                                    |
| Focus on the status line after a Retry, by keyboard | [1280](../screenshots/42-03/retry-focus-1280.png)                                                                                    |

### For 04: the description's Skeleton

The loading card has Skeletons for the image, the name and the details only. 01's picture also has 4 lines for the description, but until 04 nothing would replace them. 04 must:

- add the 4 lines in `ArtistCard` after the details' Skeleton, 1rem below it, each 0.9em high in a line of 1.55em, as in [the picture](../screenshots/42-01/page-loading-1280.png). The name's and details' Skeletons already take the room that puts them there;
- show them only while a description may still come, and take them away without a gap when there is none. On a phone or tablet that moves the discography up, so decide how long they stand when the Artist is there and its description is not;
- put the description after the details in the same place, 1rem below them. Nothing is reserved for it now.

### Choices 01 left open

- **Back link:** 1rem above the first card, as on the Album page.
- **Card names:** the cards are regions, "Artist details" (after the Album page's "Album details") and "Discography".
- **Artist known from saved Albums while the page still loads:** name and menu, with the Skeleton for the details. It goes if the Artist cannot be loaded.
- **An Artist without details:** no empty line.
- **Image Skeleton:** the image's 0.75rem corners in both loading states. 01's two pictures differ: the "Image loading" one has smaller corners.
- **Focus on the status line while it is only announced:** its outline is a flat bar midway between the heading and the filter. Without that it ran through the filter's label.
- **Filter and sort** stand below each other when the page's column is up to 26rem wide, as with 32px text at 1280, where the sort's value was cut off. Nothing changes at 1280, 768 and 390 with normal text.
- **The missing Artist image** has the page colour everywhere, so the gallery shows it on a card with the covers.

Two pictures of 01 were not followed exactly. At 768 and 390, "No description" has about 1rem of empty space under the details, which 01's text rules out. The other is the description's Skeleton, above.

**Kept as in the pictures:** the Album Skeletons stand 24px lower than the Albums that replace them, as before this epic. [08](./08-stop-the-albums-from-moving-up-when-they-replace-their-skeletons.md) asks whether to change that.

### Tests

**Seen failing first**, in `tests/artist-page-browser.app.test.ts`:

- "the Artist and the discography each have a card that fits every width": the parts on the layout, the card's own width, enlarged text, loading, no image, not loaded and saved Albums only failed because the two regions did not exist. "Layout" failed once more while the name was centred beside the image. The parts "an Artist without details" and "an Album shows its outline when used", and the check that the sort stands below the filter, were not seen failing.
- "the Skeletons of Search results have artwork of the real size": 131 by 80 px instead of 80 by 80.
- "no outlined element sits inside an outlined card…" in `tests/nested-outlines-browser.app.test.ts`: it named all four Retry buttons while they still had outlines.

No test or assertion was removed or weakened. The existing tests for the focus after each Retry, for returning from an Album and for the stored discography pass unchanged.

**Not checked:** a screen reader, browser zoom at 200% (32px root text was), and real covers.
