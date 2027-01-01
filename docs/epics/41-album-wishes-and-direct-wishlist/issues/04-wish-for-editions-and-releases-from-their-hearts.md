# 04: Wish for Editions and Releases from their hearts

**Type:** implementation

**What to build:** An Edition's heart opens the same Format popover for its own wish, a Release's heart switches its wish on and off, and the Wishlist half of the collection dialog goes. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** resolved

- [x] An Edition's heart is on only for its whole-Edition wish, and changes or removes only that one. Its card shows the chosen hint while its Releases are wished for.
- [x] A Release's heart adds or removes its wish in one press without a dialog, also when it is the Album's last entry. On phones the Release menu does the same.
- [x] A Release that is in the Library, or that another Album holds, still cannot be wished for, and the heart says why.
- [x] A wish for an Edition that no longer exists is refused with 409, and the page then shows the current Editions.
- [x] "Manage Wishlist", "Edit Wishlist selections" and the dialog's Wishlist code are gone, in the interface and on the server. The Library dialog works as before.
- [x] The user guide describes the hearts instead of the dialog.
- [x] Added on 2027-01-01 by the user's decision: Library and Wishlist cards say "Standard edition · CD" instead of "Standard · CD", as the approved picture does. The filter field finds what it found before.

## Answer

An Edition's heart opens the popover of [03](./03-wish-for-an-album.md)
for its own wish, and a Release's heart adds and removes its wish at once. All
three kinds go through `PUT` and `DELETE /api/albums/<id>/wish`, with a target.
The dialog is now only the Library dialog. Its requests refuse the Wishlist with
400, so that a page that was open before the update cannot save a wish as a Copy.

- Edition cards with a count: [1280 wide](../screenshots/41-04/edition-cards-1280.png), [390 wide](../screenshots/41-04/edition-cards-390.png)
- Adding: [1280 wide](../screenshots/41-04/popover-add-1280.png), [390 wide](../screenshots/41-04/popover-add-390.png)
- An existing wish, with wishes for its Releases: [1280 wide](../screenshots/41-04/popover-exists-1280.png), [390 wide](../screenshots/41-04/popover-exists-390.png)
- The tooltip: [1280 wide](../screenshots/41-04/tooltip-1280.png), [390 wide](../screenshots/41-04/tooltip-390.png)
- Release rows, one wished for and one owned: [1280 wide](../screenshots/41-04/release-rows-1280.png), [390 wide](../screenshots/41-04/release-rows-390.png)
- A refused wish: [1280 wide](../screenshots/41-04/outdated-1280.png), [390 wide](../screenshots/41-04/outdated-390.png) (its answer was made up)
- "Standard edition" on the cards: [1280 wide](../screenshots/41-04/wishlist-cards-1280.png), [390 wide](../screenshots/41-04/wishlist-cards-390.png)
- The longest card line, with all Formats: [1280 wide](../screenshots/41-04/longest-card-line-1280.png), [390 wide](../screenshots/41-04/longest-card-line-390.png)

### Settled here

- **On phones** the Release's heart is an icon button under its menu, since
  40/16 took the collection actions out of that menu. The icon does the same in
  one press, so the menu got no Wishlist item back.
- **A refused wish** (409) closes the popover. The current Editions show, with
  the reason under the "Editions" heading and in a toast. If they cannot be
  loaded, the popover stays with the reason and the choices. A wish is also
  refused when its Edition is of another kind than the page showed, because a
  whole-Edition wish follows the kind, and so is removing one.
- **Names of the hearts:** "Add Deluxe edition to Wishlist", "On Wishlist: change
  or remove Deluxe edition wish", and in a row "On Wishlist: remove wish".
- **Toasts:** "Deluxe edition saved on Wishlist.", "… removed from Wishlist.",
  and for a Release "Ten added to Wishlist." and "Ten removed from Wishlist."
- **Focus** stays on the heart. When the card goes with its last entry, the
  "Editions" heading gets it. When an owned Release loses an old wish, its heart
  is blocked and the row's Library button gets it.
- **The count on a card** includes a wish whose Release is now on another Album.
- **The card name** comes from one place, for both pages. The filter text is
  unchanged. No other page shortens the name. "Standard" in the demo's review
  table (`src/demo-mode/fixtures.ts`) is a kind of sample, not an Edition's name.

### Tests

Seen failing, each with the behaviour taken out:

- `album-wish`: a removal that takes the Releases' wishes too ("an Edition's wish
  is saved, changed…": one wish short); a target whose kind is not compared, and a
  null target once there are Editions ("a wish for an Edition that is gone…" and,
  in `derived-editions`, both "a save from a page opened before…": 200, not 409).
- `release-row-changes`: no check for an existing wish ("a row adds a wish… once":
  3, not 2); the Wishlist accepted ("the Library requests refuse the Wishlist" and,
  in `scoped-collection-actions`, "removing an Edition…": 200, not 400).
- `wishes`, "an Edition's heart counts…": its own wish counted.
- `edition-wish-browser`: no count on the card; the focus lost when the Unknown
  edition is stored, and when a card goes; no handling of the 409.
- `release-row-actions-browser`: an on heart that opens the dialog (the phone row,
  the focus in both layouts, and "a Release's heart removes the Album's last
  entry at once").
- `collection-cards-browser`, "each Edition line…": "Standard · CD, Vinyl/LP".

Not seen failing: "the first wish for an Edition of an Album without any creates
its Unknown edition" and the new invalid requests in `album-wish`.

Removed or changed, because the Wishlist dialog and its questions are gone:

- `collection-confirmations`: the three cases about wishes.
- `release-row-changes`: a dialog save that is refused for a wish.
- `outdated-edition-dialog-browser`: the Wishlist dialog; `edition-wish-browser`
  has the heart's case.
- `moved-release-browser` and `moved-release-draft-browser`: the dialog cases that
  moved a wish now move a Copy in the Library dialog.
- `exact-release-browser`: saving a whole-Edition wish with four exact Releases at
  once, which no control does now. Its other checks use the Library dialog.
- `browser`: the question before a wish is removed or its choices are dropped.
  The popover is checked at 320 wide instead of with the page's zoom at 2.
- `edition-selections`, `exact-release-selections`, `derived-editions`,
  `wishlist`, `collection-entry-dates`, `artwork`, `release-album-move`,
  `scoped-collection-actions`, `edition-selection-browser`, `artist-browser` and
  `check-standalone` save their wishes through the hearts' route.
  `wishlist` now expects Formats in Discfolio's order, not in the order sent.

**Changed after the review of the epic:** a heart could show as off although its
wish was stored, when a Release row's change or another wish was still being saved:
the older answer came last. Every change of the page, and every loading of its
selections, now waits until the one before it is saved and shown (`inTurn` in
`edition-selections.tsx`). The pressed control shows its Spinner from the start.
"Manage Library" and "Edit Library selections" are unavailable while a wish or a
removal is being saved, as the Library button was before.

Seen failing, in `overlapping-changes-browser`: "a wish waits for another change…"
and "the offer, a Release row and "In Library" wait…", against the page as it was
(the second request was sent at once).
