# 01: Choose the wish popover, hints and confirmation

**Type:** design

**What to build:** Choose with the user how the new Wishlist pieces look: the Format popover of a heart (adding, and changing or removing), the hint about wishes at lower levels on the Album and on an Edition card, "Any edition" on a Wishlist card, the confirmation dialog, and the success toast with its "Remove from Wishlist" button. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Two candidates for each piece are shown as real screenshots, at desktop width first, then at phone width for the chosen one.
- [x] The round covers an Album with a wish at every level, and a toast when both the Album wish and the Edition's wish fit the new Copy.
- [x] The choices, with their wording, are recorded in the Answer, and the prototypes are deleted.

## Places, widths, sizes and longest texts

Widths: the Album page stacks its top panel under 39.5rem of container width,
and under 42rem (phones) an Edition card is a row with a small cover. Toasts
are at most 28rem and dialogs 32rem, both less a 1rem margin on each side.

| Piece                         | Where                                                                                                                                                                                                         | Size                               | Longest text                                                                                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Format popover, adding        | Album page: the Album's heart (text button) and each Edition card's heart (icon button). The Release rows' hearts open none.                                                                                  | About 16rem, anchored to the heart | "Any format", "Vinyl/LP", "CD", "Digital", "Cassette", "Add"; with a target name, an Edition name of up to 100 characters or an Album title ("Nights of the Dead, Legacy of the Beast: Live in Mexico City") |
| Format popover, existing wish | The same two hearts when on                                                                                                                                                                                   | The same                           | The same, with "Save" and "Remove"                                                                                                                                                                           |
| Hint about lower-level wishes | Album page top panel (Editions and Releases); each Edition card (its Releases), grid card or phone row                                                                                                        | Card: 12rem or more wide           | "12 Editions and 34 Releases on your Wishlist"                                                                                                                                                               |
| "Any edition"                 | Wishlist page card, under title and artist, beside the Album's other wish lines; also read in the card link's name                                                                                            | Card: 8rem or more wide            | "Any edition · Vinyl/LP, CD, Digital, Cassette"; other lines carry Edition names of up to 100 characters                                                                                                     |
| Confirmation dialog           | Removing an Album's or Edition's Copies (hero and card "In Library"); removing Copies by saving the Library dialog (deselected Editions, exact Releases); discarding its unsaved edits (over the open dialog) | 32rem at most                      | Album title and Edition name as above; a long Release list                                                                                                                                                   |
| Success toast                 | Adding a Copy from a Release row or the Library dialog, on the Album page                                                                                                                                     | 28rem at most                      | "<Release title> added to Library." with "Remove from Wishlist" and "Dismiss"                                                                                                                                |

## Answer

The user chose these designs in three rounds of prototypes and approved them
for building. The prototypes are deleted. The pictures show them with made-up
wishes, counts, removal lists, toasts and Wishlist cards; the card with the long
title borrows another Album's cover.

### Format popover

- Opened by an Album's or an Edition's heart, below it, about 18rem wide.
- Adding: an outlined heart and "Add to Wishlist"; the target, "Any edition of
  <Album title>" or the Edition's name; the chips "Any format" (preselected),
  "Vinyl/LP", "CD", "Digital" and "Cassette", a chosen one filled and starting
  with "✓"; "Add" at the right.
- When the wish exists: a filled heart and "On your Wishlist", the same target,
  the saved choice in the chips, "Remove" as a link at the left and "Save" at
  the right.
- While there are wishes below, the sentence of the count stands under the
  target with a gold heart, at every width.
- A long Album title or Edition name wraps.
- Near an edge it moves and opens upwards. On a phone its bottom collision
  padding is the height of the fixed bottom navigation, so that it never opens
  into it.

- Adding, Album: [1280 wide](../screenshots/41-01/popover-add-1280.png), [390 wide](../screenshots/41-01/popover-add-390.png)
- Adding, Edition: [1280 wide](../screenshots/41-01/popover-add-edition-1280.png), [390 wide](../screenshots/41-01/popover-add-edition-390.png)
- Wish exists, with the sentence: [1280 wide](../screenshots/41-01/popover-exists-1280.png), [390 wide](../screenshots/41-01/popover-exists-390.png)
- Longest Album title: [1280 wide](../screenshots/41-01/popover-longest-album-1280.png), [390 wide](../screenshots/41-01/popover-longest-album-390.png)
- Longest Edition name (the card behind keeps its short name): [1280 wide](../screenshots/41-01/popover-longest-edition-1280.png), [390 wide](../screenshots/41-01/popover-longest-edition-390.png)
- Opening upwards above the navigation: [390 wide](../screenshots/41-01/popover-upwards-390.png)

### Count and tooltip

- A small count sits on the corner of the heart: on the Album, its wished
  Editions and Releases together; on an Edition card, its wished Releases. It
  shows whether the heart is on or off.
- Its sentence on the Album: "1 Edition and 3 Releases also on your Wishlist",
  and without "also" while the Album itself is not wished for: "1 Edition and
  3 Releases on your Wishlist".
- On a card: "1 Release on your Wishlist" or "2 Releases on your Wishlist",
  never with "also".
- The shared tooltip shows the sentence above the heart on hover and keyboard
  focus. Where it shows, it replaces the heart's native title.

- Album: [1280 wide](../screenshots/41-01/count-album-1280.png), [390 wide](../screenshots/41-01/count-album-390.png)
- Album, heart off: [1280 wide](../screenshots/41-01/count-album-heart-off-1280.png), [390 wide](../screenshots/41-01/count-album-heart-off-390.png)
- Album, large count: [1280 wide](../screenshots/41-01/count-album-largest-1280.png), [390 wide](../screenshots/41-01/count-album-largest-390.png)
- Edition cards: [1280 wide](../screenshots/41-01/count-edition-cards-1280.png), [390 wide](../screenshots/41-01/count-edition-cards-390.png)
- Tooltip, Album: [1280 wide](../screenshots/41-01/tooltip-album-1280.png), [390 wide](../screenshots/41-01/tooltip-album-390.png)
- Tooltip, heart off: [1280 wide](../screenshots/41-01/tooltip-album-heart-off-1280.png), [390 wide](../screenshots/41-01/tooltip-album-heart-off-390.png)
- Tooltip, card: [1280 wide](../screenshots/41-01/tooltip-edition-1280.png), [390 wide](../screenshots/41-01/tooltip-edition-390.png)
- Longest sentence: [1280 wide](../screenshots/41-01/tooltip-longest-1280.png), [390 wide](../screenshots/41-01/tooltip-longest-390.png)

The 1280 tooltips are shown on hover, the 390 ones on keyboard focus.

### Wishlist card

- "Any edition" is a gold pill, listed first, with its Formats always on their
  own line 6 px below it: "Any format", or names such as "Vinyl/LP, CD,
  Digital, Cassette".
- On every Wishlist card, with an Album wish or not, 12 px separate two wishes
  (4 px before). The lines of Edition wishes are otherwise unchanged.

- Wishlist cards: [1280 wide](../screenshots/41-01/wishlist-cards-1280.png), [390 wide](../screenshots/41-01/wishlist-cards-390.png)

### Confirmation

- Every removal: "Remove from Library"; the Album's cover and title; a list of
  what is removed; "Kept: the Album’s details and your Edition corrections.";
  "Cancel" and "Remove N Copies", the two buttons equally wide, "Cancel"
  focused at first.
- Removing an Album's or an Edition's Copies: a row per Edition, such as
  "Expanded edition (+1 track) · 2 Copies: CD, Digital".
- A Library dialog save that removes Releases: a row per Release, such as
  "1985 · Germany · CD".
- A save that both deselects Editions and removes Releases asks once, in one
  dialog: "Deluxe edition · 1 Copy: Vinyl/LP" for a deselected Edition, the
  Edition's name before each Release ("Standard edition · 2016 · Europe ·
  Digital Media"), and a button that counts all Copies.
- A long list scrolls by itself; the title and the buttons stay in view.
- Discarding edits: "Discard unsaved changes"; cover and title; a row per edit,
  such as "Standard edition: added, Vinyl/LP" or "Expanded edition (+1 track):
  removed"; "These choices have not been saved."; "Keep editing" and "Discard
  changes".
- Over the open Library dialog, that dialog stays and is dimmed.

- Album: [1280 wide](../screenshots/41-01/confirm-album-1280.png), [390 wide](../screenshots/41-01/confirm-album-390.png)
- Edition: [1280 wide](../screenshots/41-01/confirm-edition-1280.png), [390 wide](../screenshots/41-01/confirm-edition-390.png)
- Releases: [1280 wide](../screenshots/41-01/confirm-releases-1280.png), [390 wide](../screenshots/41-01/confirm-releases-390.png)
- Editions and Releases: [1280 wide](../screenshots/41-01/confirm-editions-and-releases-1280.png), [390 wide](../screenshots/41-01/confirm-editions-and-releases-390.png)
- Twelve rows: [1280 wide](../screenshots/41-01/confirm-many-rows-1280.png), [390 wide](../screenshots/41-01/confirm-many-rows-390.png)
- Longest names: [1280 wide](../screenshots/41-01/confirm-longest-1280.png), [390 wide](../screenshots/41-01/confirm-longest-390.png)
- Over the Library dialog, save: [1280 wide](../screenshots/41-01/confirm-over-library-dialog-save-1280.png), [390 wide](../screenshots/41-01/confirm-over-library-dialog-save-390.png)
- Over the Library dialog, discard: [1280 wide](../screenshots/41-01/confirm-over-library-dialog-discard-1280.png), [390 wide](../screenshots/41-01/confirm-over-library-dialog-discard-390.png)

### Success toast

- "Done: <title> added to Library." with "Dismiss"; below a divider "This wish
  is now fulfilled:" or "These wishes are now fulfilled:", a row with a gold
  heart per wish, such as "Any edition (any format)" or "Expanded edition (+1
  track) (CD, Digital)", and a gold "Remove from Wishlist" button.
- With that button the toast stays 12 seconds instead of 6, pausing while it is
  pointed at or holds the focus.

- One wish: [1280 wide](../screenshots/41-01/toast-one-wish-1280.png), [390 wide](../screenshots/41-01/toast-one-wish-390.png)
- Both wishes: [1280 wide](../screenshots/41-01/toast-two-wishes-1280.png), [390 wide](../screenshots/41-01/toast-two-wishes-390.png)
- Longest text: [1280 wide](../screenshots/41-01/toast-longest-1280.png), [390 wide](../screenshots/41-01/toast-longest-390.png)

### Not shown

For the build tickets to settle:

- pending and error states;
- where the focus goes when the popover or a confirmation closes;
- how a screen reader gets the count's sentence from the heart;
- the sentence when only Editions or only Releases are wished for below, and a
  button for a single Copy;
- discard rows for other edits, such as chosen Releases or changed Formats;
- the toast's first line after adding from the Library dialog, which now says
  "Library selections saved.".

### A fix outside the design

The full check failed because of a fault this ticket did not cause, fixed here:
on Windows, listing the processes broke when any command line on the machine
held a curly quote, so `ticket:land` and `worktree:clean` failed. The new test
"lists a command line with characters outside the OEM code page" was seen
failing with "Expected ',' or '}' after property value in JSON". No test was
removed or weakened.

A second one was a flaky test: three checks in `tests/worktree-clean.test.ts`
said the worktree list never contains a short name such as `t6`, which the
random temporary folder name (`wt-clean-6t64GW` in the failing run) can. They
now look for the worktree's branch, so they check the same thing more exactly.
