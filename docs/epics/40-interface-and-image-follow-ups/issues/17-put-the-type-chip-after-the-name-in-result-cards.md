# 17: Put the type chip after the name in result cards

**Type:** implementation

**What to build:** In the result cards of the Search page and of the Artist page's discography, the chip that says "Album" or another type stands after the name instead of before it. The Artist chip on the Search page moves too, so that all result cards read alike. The user asked for this on 2026-12-28. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The type chip follows the name in Album and Artist cards on the Search page and in the discography, at every width and text size.
- [x] With a long name the chip follows the last word. It may wrap to a line of its own, but never breaks inside.
- [x] A card link's accessible name has the name first, with a space before the type, such as "Full Circle Album".
- [x] The Skeletons of the cards have the chip after the name too.
- [x] Browser tests cover the order, the wrapping and the accessible name.

## Answer

On the Search page, "Artist" and "Album" now stand after the name, in the line of its last word. Where the chip does not fit there, it moves whole to the next line. The Skeletons of both lists have the chip after the name too.

- The cards of the Artist page's discography have no type chip, so nothing changed there. Their only chips, "In Library", "On Wishlist" and "Saved-only", already follow the name, below it.
- An Artist card's link now reads "Tom Misch Artist". An Album card's link has a name of its own, title, Artist and year, which never had the type; the chip beside it is read after the title, with a space between.
- The chip stands before a name nowhere else in the app.
- No test looked for the type before the name; `Album<name>` in `tests/artist-browser.app.test.ts` is the title of a made-up Album.

Test: "a result card on the Search page has its type after the last word of the name" in `tests/album-panel-layout-browser.app.test.ts` checks the Skeletons, the accessible name and the positions with short and long names at 1280, 390 and 320 wide, with 16 and 32 px text. Seen failing before the change: the first placeholder of the Skeleton was the chip.

Reviewed in the demo: [before and after at 1280 and 390 wide](../screenshots/40-17/before-and-after.png).
