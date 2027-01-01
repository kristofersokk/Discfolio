# 01: Refuse a save when the saved selections changed

**Type:** implementation

**What to build:** The fix for [39/12](../../39-catalog-follow-ups/issues/12-do-not-let-a-stale-dialog-undo-another-tab.md). A save from the collection dialog is refused with 409 when the Album's Copies or wishes are no longer those its draft was made from, and the dialog starts over from the current ones, as it does since [39/02](../../39-catalog-follow-ups/issues/02-refuse-a-save-from-an-outdated-edition-dialog.md) when the Editions changed. Removing an exact wish never adds a Copy. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A test follows the steps in 39/12 and fails first: a Release is owned and wished for, its Copy is deleted elsewhere, and saving the removal of its wish adds no Copy.
- [x] The server also adds no Copy for a Release that the request names only to remove its wish.
- [x] A save is refused, and nothing is written, when a whole-Edition Copy or wish, or an exact one, was added or removed since the draft was made. The comparison is inside the queued write.
- [x] After the 409 the dialog stays open with the current selections, and an alert says that they changed and to choose again.
- [x] "Move here" in the open dialog does not make its next save outdated.
- [x] A save goes through when nothing changed.

## Answer

Built together with the must-fix finding of the review of
[epic 41](../../41-album-wishes-and-direct-wishlist/map.md), an outdated Album page
that deletes Copies no confirmation named, because both need the same check.

The selections answer lists the id of each Copy and wish of the Album (`entries`, and
`id` in the `copies` of an Edition). The requests use them in two ways:

- **`madeFrom`** in a save from the Library dialog is what its draft was made from: the
  Editions, as before, and now the Copies and wishes too. The server compares it inside
  the queued write and answers 409 before it writes anything.
- **`confirmedCopyIds`** replaces `confirmRemoval` in that save and in "In Library": the
  Copies that the question listed, none when nothing was asked. Removing any other Copy
  is refused with 409.

Both refusals have `code: 'selections-changed'`. `removeWishReleaseIds` only removes
wishes now, and the dialog no longer sends these Releases as chosen.

- "In Library" refused: [1280 wide](../screenshots/46-01/in-library-refused-1280.png), [390 wide](../screenshots/46-01/in-library-refused-390.png)
- The dialog refused, with what is saved now: [1280 wide](../screenshots/46-01/dialog-refused-1280.png), [390 wide](../screenshots/46-01/dialog-refused-390.png)

### Settled here

- **Words and place** follow 39/02 and 41/04: "The Copies or wishes of this Album have
  changed, so nothing was saved. Check the current ones and choose again." It shows above
  the dialog's buttons, or under the "Editions" heading, and in a toast.
- **Changes of the same page** do not make an open dialog outdated: "Move here", a row
  that was still being saved, and the offer to remove fulfilled wishes. The draft takes
  over only the entries that this change was about, so what another tab did is still
  noticed.
- **A Copy that is gone already** does not stop a removal. One that is in another Edition
  or Album by now does, because the removal would leave it and still say that it was
  removed. The review of the epic added the Album: "Move here" on the Album that lists
  a Release now takes its Copy there. Seen failing first in `outdated-selections`, for
  the Album and for an Edition: the removal answered 200.
- **Only added and removed entries** count, as the ticket says. Other Formats of a wish do
  not make a draft outdated.
- **A save whose answer was lost** is refused when it is tried again, as the draft's own
  Copies are new to it. The dialog then shows them as saved.
- **Other ways to delete a Copy:** there are none. Deleting an Edition is refused while it
  has a Copy, which the database refuses too; deriving, moving and hiding Editions, moved
  Releases and "Move here" keep every Copy.

### Tests

Seen failing:

- `outdated-selections-browser`, both tests, against the page as it was: no alert, as the
  save and the removal went through.
- `outdated-selections`, with the behaviour taken out: the entries not compared ("a save
  is refused after … was added or removed elsewhere", all five), unnamed Copies removed
  ("a save removes no Copy that it does not name…" and "removing the Album (an Edition)
  from the Library…"), a wish's Release saved as a Copy ("removing the wish for a Release
  adds no Copy of it"), and a Copy in another Edition ignored.
- With the page's own changes not taken over: four tests of `moved-release-draft-browser`,
  "a Library dialog opened while a row is being saved…" in `overlapping-changes-browser`
  and "an open Library dialog can be used through the offer…" in `fulfilled-wish-browser`.
  With everything taken over: "a move does not hide from the next save…".

Changed, because the requests are others:

- All tests that save or remove through the API send `madeFrom` and `confirmedCopyIds`,
  from `tests/support/made-from.ts`. In `derived-editions`, three saves that removed
  a single Copy without `confirmRemoval` must name it now.
- `edition-selections` expects the code of the refusal, not the word "confirm".
- `release-album-move` compares Copies without their new `id`, and its dialog that was open
  during a move sends the moved entries too.
