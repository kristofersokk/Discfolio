# 04: Act on Releases from their rows

**Type:** implementation

**What to build:** Each Release row shows whether the Release is owned or wanted and offers actions to add it to the Library or Wishlist. Moving a Release to another Edition stays in the Release menu, where epic 11 put it.

**Blocked by:** 03: Build the Releases list grouped by Edition.

**Status:** resolved

- [x] Rows mark owned and wanted Releases.
- [x] Row actions add the exact Release to the Library or Wishlist.
- [x] Browser tests: owned and wanted Releases are marked; adding a Release to the Library from its row works; the Release menu's move still works in the restyled list.
- [x] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.

## Answer

Five design rounds in demo mode on No Jacket Required, shown as cropped,
outlined screenshots at 1280 and 390 px wide, all in
[screenshots/12-04](../screenshots/12-04/). No prototype code was merged.

### Rounds

1. **A** (text Add buttons and Owned or Wanted tags) and **B** (round icon
   toggles and tinted rows), against the old rows (`12-04-r1-*`). The user
   chose A, asked for the phone Add actions to move into the ⋯ menu, and
   proposed **A2** for desktop: buttons that are always there, with an icon
   and a label, such as a heart and "Wishlist", coloured when on.
2. A with the phone menu actions, and A2 (`12-04-r2-*`). The user liked
   A2's colours and phone icons, and asked for a fully filled heart on gold,
   for the desktop label to be centred vertically and for the phone icons
   to sit lower.
3. Alignment and the filled heart (`12-04-r3-*`). The desktop label was
   still too high. On phones the icons are display-only and the menu has
   Add and Remove items for both lists. The user also asked for the records
   icon to stand for the Library everywhere, as shared `LibraryIcon` and
   `WishlistIcon` components: [07](./07-share-the-library-and-wishlist-icons.md).
4. Optical centring, display-only phone icons and the menu items
   (`12-04-r4-*`). Phones were approved; on desktop the label still lined up
   with the icon's top.
5. The icon at cap height with the label centred on it (`12-04-r5-*`, with
   guides). The user approved A2.

### Built

- `src/library/release-collection.ts`, unit tested in
  `tests/release-collection.test.ts`:
    - `releaseCollectionState` says whether the exact Release is in the
      Library and the Wishlist.
    - `addReleaseChange` and `removeWishChange` build the selections change
      the collection dialog's API takes. Saving replaces Edition-level
      selections, so they send every saved Edition-level Copy or wish
      unchanged. A Release that is not in an Edition yet cannot be added.
    - `removeReleaseAction`: removing from the Library always opens the
      collection dialog, since it deletes Copies. An exact-Release wish has
      no details, so it is removed directly, unless it is the Album's last
      collection entry.
- `LibraryIcon` (records on a shelf) and `WishlistIcon` (a heart, solid when
  `filled`) in `src/app/collection-icons.tsx`. This ticket uses them only in
  the rows and marks; 07 uses them everywhere else.
- `EditionSelections` provides the collection to the Releases list through
  `useReleaseCollection` (`release-collection-context.tsx`), so the rows and
  the dialog share one state. States update after each action without a
  reload, along with the hero buttons and navigation counts.
- **Desktop:** each row has "Library" and "Wishlist" buttons left of ⋯
  (`release-collection-actions.tsx`). Off is a neutral filled button with no
  border; on is green or gold with `aria-pressed="true"`. The icon is 16px;
  the label is trimmed to its capitals (`text-box`), so its middle sits on
  the icon's drawn centre: measured within 0.1px.
    - An off button adds the exact Release and shows the Button's pending
      Spinner.
    - An on button opens the collection dialog for the Release's Edition,
      with its exact Releases open and the Release's choice focused. For an
      Edition without an Edition-level selection, the dialog shows only its
      exact Releases, and saving sends only those.
    - Failures show in the row as an alert, and as a toast.
- **Phones (30rem and narrower):** the buttons are hidden. Display-only icons
  beside the title mark the Library and Wishlist, with "In Library" and "In
  Wishlist" for screen readers, centred on the title's first line (within
  0.2px). The ⋯ menu starts with "Add to" or "Remove from" items for both
  lists, above "Move to Edition…".
- The pending `Button` and `Spinner` come unchanged from epic 13
  (`integration/13-loading-states`), which epic 12 has not merged yet. They
  are copied file for file, with only their CSS, so the later merge only
  needs the duplicated CSS block in `globals.css` resolved.
- `tests/release-row-actions-browser.test.ts` uses the demo data and covers:
  owned and wanted Releases marked by pressed buttons and phone icons;
  adding from the row with its Spinner; an on button opening the dialog at
  the Release; the phone menu items, direct wish removal and the dialog for
  Library removal; and moving a Release keeping its membership.
- Existing browser tests now expect the phone menu's Library and Wishlist
  items, and Tab from a group header reaching the first row's Library button.
- Review screenshots in demo mode, outlined:
  [desktop](../screenshots/12-04/12-04-final-desktop.png),
  [desktop close-up](../screenshots/12-04/12-04-final-desktop-zoom.png),
  [mobile](../screenshots/12-04/12-04-final-mobile.png) and
  [mobile menu](../screenshots/12-04/12-04-final-mobile-menu.png).
