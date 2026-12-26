# 02: Build the collapsible sidebar

**Type:** implementation

**What to build:** The chosen sidebar design from tablet width up: a header toggle and Ctrl+B collapse it to an icon strip with tooltips and count badges, and a cookie remembers the state so the server renders it on the first frame.

**Blocked by:** 01

**Status:** resolved

- [x] Browser tests cover the toggle, Ctrl+B, the remembered state across reloads and the server-rendered collapsed state.
- [x] Screenshots expanded and collapsed at 1280 wide are attached to the Answer.

## Answer

Built as 21/01 describes, with no visible departure from the design. The
sidebar applies from 48rem up, the app's sidebar width.

### Screenshots

The red outline marks the navigation; it is not part of the design.

- [Expanded, 1280](../screenshots/21-02/desktop-expanded-1280.png)
- [Collapsed, 1280, pointer on Wishlist](../screenshots/21-02/desktop-collapsed-1280.png)
- [Expanded, 768](../screenshots/21-02/tablet-expanded-768.png) and
  [collapsed, 768](../screenshots/21-02/tablet-collapsed-768.png)
- [Top bar until 21/03, 390](../screenshots/21-02/phone-until-21-03-390.png)
- [Focused toggle, 1280](../screenshots/21-02/desktop-toggle-focus-1280.png),
  after the review drew its ring inside the button, clear of the mark. The ring
  is 8.9 to 1 on the panel and 5.3 to 1 on the hover background

### What the design left open

- Tooltip: a shared atom on Base UI, also in the component gallery. It opens
  after 150 ms of hover, or at once on keyboard focus, and Escape closes it. It
  is hidden from assistive technology, which already gets the name and count
  from the link.
- Counts: a Skeleton while loading and "—" when unavailable, in the count's
  place, so the icon does not move. The tooltip then says "Loading count" or
  "Count unavailable".
- Contrast (calculated from the tokens): active label 6.4, count on the active
  item 5.5, other counts 7.7, toggle on hover 4.6, focus ring 8.9, all to 1.
- Ctrl+B does nothing in a text field, or below 48rem where there is no
  sidebar. The toggle names it with `aria-keyshortcuts`.
- The width moves in 200 ms, without motion under reduced motion. A window too
  short for the panel scrolls it.

### Structure, and what 21/03 builds on

- `Navigation` (`src/app/navigation.tsx`) loads the counts once and gives the
  same `NavigationItem`s to `Sidebar` and `TopBar`. Both are on the page and
  the stylesheet shows one, because the server does not know the width.
- 21/03 replaces `TopBar`, adding its own `layout` to `NavigationLink`, and
  reuses `Brand`. Until then the top bar has the new item look.
- Reading the cookie in the root layout makes every page render on request.
  The pages used to be prerendered.

### Tests

`tests/sidebar-browser.app.test.ts`. Before the build, nine of its ten cases
failed, waiting for a "Sidebar" button or a navigation count that did not
exist. The tenth, reaching every link in a short window, passed already and
guards the now sticky panel.

Found on the way: [04](./04-browse-controls-overlap-at-tablet-widths.md).
