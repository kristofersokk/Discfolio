# 10: Tell derived names apart from collector names

**Type:** implementation

**What to build:** The decision for [11/10](../../11-derived-editions/issues/10-tell-apart-a-derived-name-that-matches-a-rename.md). When a refresh derives a name that matches a collector's rename or a collector-made Edition's name on the same Album, the collector's name wins and the derived Edition is told apart by the derived rules (track count, country, date), as derived names already are from each other.

**Blocked by:** 09

**Status:** resolved

- [x] Tests for a matching rename and a matching collector-made Edition.

## Answer

`deriveEditions` (`src/library/edition-derivation.ts`) ends by telling every
derived name apart from the names the collector gave (`tellApart`). A collector's
name is that of any collector-made Edition, or the rename of an Edition that is
shown. Names are compared without case, as when a rename is refused.

- **Order of details.** "Deluxe edition" becomes "Deluxe edition (20 tracks)",
  then adds the country of its earliest Release, else that Release's date, else
  gets a number. An Expanded edition starts at the country, as its name has a
  track count already.

Decided here:

- **Standard and Unknown.** The Standard edition follows the same rules:
  "Standard edition (17 tracks)". The Unknown edition only gets a number, since
  its Releases share no tracklist that a detail could describe. So does an
  Edition that no group holds, as in [08](./08-move-whole-edition-copies-with-their-kind.md).
- **Hidden Editions.** A hidden Edition's rename does not count. It counts again
  when a Release comes back, or when an out-of-date page saves a Copy or wish to
  it; that save now derives the Editions again.
- **Corrections.** Renaming an Edition, undoing a rename and deleting a
  collector-made Edition derive the Editions again. Otherwise an undone rename
  could restore a name the collector had since given to another Edition. A
  derived name goes back to the plain one when the collector's name is gone.
- **Identity.** An Edition is now found by kind, keyword and track count when
  only the details of its name differ, whether renamed or not. Before, only
  renamed ones were (09).
- **Library.** A Standard edition's row now shows its name when that is not
  "Standard edition".

For 11: the "(20 tracks)" added here and the match by track count both use the
group's `trackCount`, so they follow whatever that counts.

Seen failing first in `tests/derived-editions.test.ts`: a rename and a
collector-made Edition each shared "Deluxe edition" with the derived one; the
Expanded name kept only "+1 track"; a returning hidden Edition shared its
name; undone renames of a Deluxe, Standard, Unknown and emptied Edition
restored names already in use.
