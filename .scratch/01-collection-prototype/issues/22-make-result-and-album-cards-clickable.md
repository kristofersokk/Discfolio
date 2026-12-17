# 22: Make search results and album cards clickable

**Type:** task

**Status:** resolved

Make the full surface of search results and album and artist cards navigate to
their respective detail pages, without interfering with links or other
interactive controls within a card.

- [x] Album and artist search results navigate to the corresponding detail page
      when clicking or tapping anywhere on the card outside another control.
- [x] Album cards in Library, Wishlist, and artist discographies behave the
      same way, including artwork, metadata, and unused card space.
- [x] Artist credit links and any other nested interactive controls retain their
      own destinations or actions and do not also activate the album card.
- [x] Preserve normal link behavior, keyboard access, visible focus, and
      accessible names without nesting interactive elements. Preserve artist
      discography navigation context and scroll restoration.
- [x] Add focused browser coverage for card surfaces, independent artist links,
      keyboard navigation, and existing navigation behavior.

## Answer

Implemented explicit card navigation for search, Library, Wishlist, and artist
discography cards. Card clicks navigate to the album detail while nested links
and controls keep their own actions. Existing title links preserve keyboard
navigation, visible focus, accessible names, and discography scroll restoration.

Focused browser coverage was added for artwork/card surfaces and activating
nested artist-credit links. Validation passed: lint, format check, typecheck,
full test suite, and production build.
