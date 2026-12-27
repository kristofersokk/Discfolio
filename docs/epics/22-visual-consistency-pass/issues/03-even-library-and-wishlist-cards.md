# 03: Even Library and Wishlist cards

**Type:** implementation

**What to build:** Library and Wishlist cards show "Edition · Format", both pages offer the same format chips including Unknown, cards in a row share one height with titles clamped to two lines and a tooltip, and Artist names use one style with an underline only on hover or focus.

**Blocked by:** None

**Status:** resolved

- [x] Browser tests cover card details, chips and Artist name links.
- [x] Screenshots at 1280 and 390 wide are attached to the Answer.

## Answer

Built as candidate B of the design sheet, which the user chose: the Artist follows the title directly, and the Edition lines sit at the bottom of the card, so they end together in a row. Titles are cut to two lines. The shared `Tooltip` shows the whole title on hover and keyboard focus, only when the title is cut; for this it got the options `wraps` and `opensWhen`.

The user also decided these points on 2026-12-27:

- A Library Edition with a Copy of no known Format says "Unknown format", after its known Formats if it has any.
- The Wishlist has no Unknown chip, because a wish has chosen Formats or any Format. This narrows the ticket's "the same format chips including Unknown": only the Library has that chip, as before.
- Artist names on Search cards are underlined only on hover or focus, like those on the Library and Wishlist.

One CSS rule sets the Artist name style for every Album card, so the Artist page's cards have it too. The Album page's heading is not a card and keeps its underlined links. `ArtistCredits` is used by four views and moved to `src/components/molecules/artist-credits.tsx`; the component gallery shows it and the wrapped tooltip.

Tests seen failing in the new `tests/collection-cards-browser.app.test.ts`, run on the old source with the old class names in place of the new `data-slot` hooks: the Edition line was `Standard` instead of `Standard · CD, Vinyl/LP`; the title heights were 115 and 38 at 1280 wide, and 163 and 38 at 390; no tooltip opened; and the Artist link was underlined without hover. The chips test passed there, since the chips did not change. The assertions added to the gallery test were not run before the change.

Screenshots from the demo, with the pointer on the cut title in the Library and on an Artist in Search. The demo has no Album by several Artists, so that credit was put into the API response of one Album:

- Library: [1280](../screenshots/22-03/22-03-library-1280.png), [390](../screenshots/22-03/22-03-library-390.png)
- Wishlist: [1280](../screenshots/22-03/22-03-wishlist-1280.png), [390](../screenshots/22-03/22-03-wishlist-390.png)
- Search: [1280](../screenshots/22-03/22-03-search-1280.png), [390](../screenshots/22-03/22-03-search-390.png)
