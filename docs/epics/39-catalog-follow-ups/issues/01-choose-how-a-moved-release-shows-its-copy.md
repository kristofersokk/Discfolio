# 01: Choose how a moved Release shows its Copy

**Type:** design

**What to build:** Choose with the user how the new Album's Release row shows "In your Library under <old Album>" (or "On your Wishlist under …") with its "Move here" action, and how the old Album's Edition card says that a Copy or wish names a Release now listed under the new Album. Hold the round together with 40/01. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Two candidates for each place are shown as real screenshots, at desktop width first, then at phone width for the chosen one.
- [x] The choice, with its wording, is recorded in the Answer, and the prototypes are deleted.

## Answer

Chosen with the user on 2026-12-27, after two rounds. The user also chose the
collection dialog's look here, because 08 needs it. "McCartney III Imagined" on
the sheets is a made-up name for the new Album.

**New Album's Release row** ("Chosen" on the
[sheet](../screenshots/39-01/2-new-album-release-row.png)):

- A tinted strip under the chips has the Library or Wishlist icon, "In your
  Library under <old Album>" or "On your Wishlist under <old Album>" with the
  old Album's name as a link, and "Move here" at its right.
- The Library and Wishlist buttons stay, disabled. On phones, "Add to Library"
  and "Add to Wishlist" in the ⋯ menu are disabled.
- The title row, buttons and chips stay exactly where they are today.

**Old Album's Edition card** (B on the
[desktop sheet](../screenshots/39-01/3-old-album-edition-card-1280.png), "Chosen"
on the [phone sheet](../screenshots/39-01/3-old-album-edition-card.png)):

- A tinted group headed "Release moved" says "Your Copy’s Release is now on
  another Album." or "Your wish’s Release is now on another Album.", with a
  filled button "Go to <new Album>". It replaces "Kept for your Copy: its
  Releases are no longer listed." when the new Album is known.

**New Album's collection dialog** (A on the
[sheet](../screenshots/39-01/4-dialog-moved-release.png)):

- The exact Release in the picker has the same tinted strip under its chips,
  with a filled "Move here", and its checkbox is disabled.
- "Move here" moves the Copy or wish at once, without "Save selections". The
  other unsaved choices stay in the dialog, and Close does not undo the move.

Turned down: a plain note line in the row and in the card, and "Move here" in
the place of the dialog's checkbox. The prototypes were injected into the demo
page and are not in the code.
