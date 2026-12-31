# 01: Choose the wish popover, hints and confirmation

**Type:** design

**What to build:** Choose with the user how the new Wishlist pieces look: the Format popover of a heart (adding, and changing or removing), the hint about wishes at lower levels on the Album and on an Edition card, "Any edition" on a Wishlist card, the confirmation dialog, and the success toast with its "Remove from Wishlist" button. See the [spec](../spec.md).

**Blocked by:** None

**Status:** claimed

- [ ] Two candidates for each piece are shown as real screenshots, at desktop width first, then at phone width for the chosen one.
- [ ] The round covers an Album with a wish at every level, and a toast when both the Album wish and the Edition's wish fit the new Copy.
- [ ] The choices, with their wording, are recorded in the Answer, and the prototypes are deleted.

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

## Choices so far

From round 1, at desktop width; round 2 refines them.

- **Popover:** titled "Add to Wishlist" or "On your Wishlist", naming the
  target, with the Formats as chips and "Remove" as a link beside "Save".
- **Hint:** a count on the heart, with its sentence in a tooltip on hover and
  keyboard focus, such as "1 Edition and 3 Releases also on your Wishlist" or
  "2 Releases on your Wishlist".
- **"Any edition":** a gold chip on the Wishlist card.
- **Confirmation:** the Album's cover and title, a list of what is removed and
  what is kept. A Library dialog save that removes both deselected Editions and
  Releases asks once.
- **Toast:** names the wishes that the Copy fulfils, and stays 12 seconds when
  it offers "Remove from Wishlist".
