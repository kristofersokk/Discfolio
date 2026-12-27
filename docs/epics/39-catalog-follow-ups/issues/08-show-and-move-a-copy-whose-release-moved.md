# 08: Show and move a Copy whose Release moved

**Type:** implementation

**What to build:** The fix for [24/18](../../24-catalog-and-edition-correctness/issues/18-show-a-copy-whose-release-moved-to-another-album.md). Build the design chosen in 01. An exact Release counts as owned or wanted in the Album that lists it now, also when its Copy or wish is still in the old Album, and "Move here" brings the entry over. See the [spec](../spec.md).

**Blocked by:** 01, 02

**Status:** resolved

- [x] The new Album's Release row and the collection dialog show that the Release is in the Library or on the Wishlist under the old Album, and offer "Move here".
- [x] The server refuses to add or wish for that Release in the new Album, whichever way the request comes.
- [x] "Move here" moves every Copy and the wish that name the Release to its Edition in the new Album in one write, with their `dateAdded`. If the Release then has both a Copy and a wish, the wish is removed, as the glossary's rule asks.
- [x] The old Album's Edition card says that a Copy or wish names a Release now listed under the new Album, with a link to it, also when the Edition still has other Releases.
- [x] The demo has an Album in each of the two states.

## Answer

Built as [01](./01-choose-how-a-moved-release-shows-its-copy.md) chose. Without outlines, at 1280 and 390 px:

- Release row: Library ([1280](../screenshots/39-08/library-row-1280.png), [390](../screenshots/39-08/library-row-390.png), [390 with the menu](../screenshots/39-08/library-row-menu-390.png)) and Wishlist ([1280](../screenshots/39-08/wishlist-row-1280.png), [390](../screenshots/39-08/wishlist-row-390.png)).
- Collection dialog: [1280](../screenshots/39-08/dialog-1280.png), [390](../screenshots/39-08/dialog-390.png).
- Old Album's Edition card: a Copy whose Edition has no other Releases ([1280](../screenshots/39-08/old-album-copy-1280.png), [390](../screenshots/39-08/old-album-copy-390.png)), and a wish whose Edition has one ([1280](../screenshots/39-08/old-album-wish-1280.png), [390](../screenshots/39-08/old-album-wish-390.png)).

How it works:

- `POST /api/albums/[id]/selections` with a `releaseId` moves the entries in one queued write. A repeated move changes nothing. It answers 409 when the entry is gone or the Release is no longer in this Album.
- After a failed move the page reads what is saved. A move whose answer was lost counts as done; otherwise the message stays with the Release.
- The move changes no Edition of the new Album, so the dialog's next save passes the check of 02.
- "Kept for your Copy: its Releases are no longer listed." is gone: a stored Release always has an Album, so the new Album is always known.

States the sheets do not cover:

- Several old Albums: "In your Library under A and B". A Copy and a wish: "In your Library and on your Wishlist under A", or "In your Library under A and on your Wishlist under B". One "Move here" moves everything. Wishes in several Albums become one, with the earliest date.
- On the card, several entries: "Your Copies’ Releases are now on other Albums.", headed "Releases moved", with a button for each Album.
- An entry that the new Album already has as well can still be removed there.
- A link in the dialog's strip asks before unsaved choices are discarded.

Tests seen failing first, on the code before this ticket:

- `release-album-move.test.ts`: the new Album listed no such Release, and the route had no `POST`.
- `moved-release-browser.app.test.ts`: the "Release moved" group and the strip never appeared.
