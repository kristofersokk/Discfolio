# 03: Build the phone navigation

**Type:** implementation

**What to build:** Phones get the navigation chosen in the design round in place of the current top bar.

**Blocked by:** 02

**Status:** resolved

- [x] A browser test navigates on a phone-sized viewport.
- [x] Screenshots at 390 wide are attached to the Answer.

## Answer

Built as 21/01 describes, with no visible departure from the design.

### Screenshots

The red outline marks the bar; it is not part of the design.

- [Top of the Library page, 390](../screenshots/21-03/phone-top-390.png)
- [End of the page, 390](../screenshots/21-03/phone-end-390.png)
- [Between phone and tablet, 640](../screenshots/21-03/wide-phone-640.png)

### What the design left open

- The bar serves every width below 48rem, always across the full window.
- Counts load and fail as in the sidebar: a Skeleton, then "—".
- In windows up to 22.5rem wide the count loses its side padding, so that three
  digits fit beside "Wishlist". With enlarged text the count goes below the
  label and the bar grows.
- With `viewport-fit=cover` the page also reaches under display cutouts, so the
  app shell, skip link and toasts now add the safe-area insets themselves.
- Page changes cross-fade the page above everything else, so the bar has a
  view transition name of its own and stays on top.
- An on-screen keyboard: by default browsers lay it over the window, bar
  included. Where it shrinks the window instead, the scroll padding keeps the
  field above the bar. Only the second case is tested, and by a smaller window;
  neither was tried on a real phone.
- The bar comes before the page in the focus order, like the sidebar.

### Tests

`tests/phone-navigation-browser.app.test.ts`. Before the build, the cases for
the bar's place, its widths, the end of each page, the keyboard, page changes
and the safe areas failed, because the top bar was still there. Navigating and
the count states passed already with the top bar and guard the new one. The
dialog and menu case first failed on its own locator, not on the missing bar.

The full check also hit a race in `tests/edition-selection-browser.app.test.ts`,
which read a dialog's focus a frame too early; it now waits for it.
