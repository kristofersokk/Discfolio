# 07: Move the remaining buttons to Button

**Type:** implementation

**What to build:** Every raw button and button-classed element or link elsewhere (Search, Artist, Library, Wishlist, navigation, toasts, artwork retry, demo) uses the shared Button.

**Blocked by:** 03

**Status:** resolved

- [x] No raw button element or button class remains outside the shared components.
- [x] No visual change beyond the chosen variants.

## Answer

Search, Artist (discography and invalid-id page), Library, toasts and the
artwork retry now use `Button` (`src/app/search/search.tsx`,
`src/app/artists/[id]/discography.tsx`, `src/app/artists/[id]/page.tsx`,
`src/app/library.tsx`, `src/app/toasts.tsx`, `src/app/album-artwork.tsx`).
Navigation links, card links and the demo page cards are links, not buttons,
and stay.

- **Search** is primary; Clear cached searches, Refresh, Load more and Retry
  are outline. Long labels keep wrapping (`whitespace-normal`) so the 200%
  zoom phone test still fits.
- **Library:** "Search Artists and Albums" is a primary link `Button`; Retry
  and Clear filters are outline.
- **Back to search** (Artist page, invalid Artist page) is an outline link
  `Button` (Back = outline).
- **Toast Dismiss** is an outline `sm` Button; **artwork Retry** is the `link`
  variant, text-xs.
- Visible changes beyond the variants: Search is ivory instead of yellow,
  and Back to search is now an outline button instead of a yellow text link.
  Heights follow the Button sizes (36 px) instead of the old 40 px.
- Removed the CSS those elements used (`.toast-dismiss`, `.back-link`,
  `.album-art-error .button`, `.search-field + .button`, the discography
  `.button` rule).
- (Replaced by the 08 lint rule.) `tests/no-raw-buttons.test.ts` failed on a raw `<button>` or a `button`,
  `secondary-button` or `toast-dismiss` class anywhere under `src`.
- With 06 merged, the global `.button` and `.secondary-button` rules and their
  states are deleted from `globals.css`. The Button `inherit` size (made for
  those classes) is now unused; left in place for a later cleanup.
  (Correction from the epic review: it is still used by the Release group
  heading toggle in `release-group.tsx`, and removing it would change that
  toggle's look, so it stays; see the Button's comment.)
- The artwork Retry is the `link` variant (this changes 06's outline Retry in
  `album-artwork.tsx`, the same component).

Screenshots (changes outlined): Search
[1280](../screenshots/18-07/18-07-search-1280.png),
[390](../screenshots/18-07/18-07-search-390.png); Artist
[1280](../screenshots/18-07/18-07-artist-1280.png),
[390](../screenshots/18-07/18-07-artist-390.png) (Back to search at the top;
Refresh discography outlined), and the phone Refresh
[after the fix that keeps it left-aligned](../screenshots/18-07/18-07-artist-fix-390.png).
The Library empty-state link, toast Dismiss and artwork Retry only show in
error or empty states and have no screenshot; browser tests cover them by role
and name.
