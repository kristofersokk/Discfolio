# 09: Keep a renamed Edition while empty

**Type:** implementation

**What to build:** The decision for [11/09](../../11-derived-editions/issues/09-keep-a-rename-when-its-edition-is-removed.md). Derivation keeps an Edition with a collector's rename (`corrected_name`) when it is left with no Releases and no Copy or wish, and the Album page, collection editors and Library hide it while it is empty. Derivation reuses it, with the rename, when Releases of its kind come back, for example after a move is undone.

**Blocked by:** 08

**Status:** resolved

- [x] A test moves a renamed Edition's only Release away and back, and the rename is kept.
- [x] The empty renamed Edition is not shown.

## Answer

`removeUnusedEditions` leaves an Edition with a `corrected_name`.
`hiddenEditionIds` (`src/library/edition-derivation.ts`) finds the renamed
Editions that no Release, Copy or wish uses, and the Album's Editions and
selections leave them out. The Library lists Copies and wishes, so it never
showed one. A group of the kind takes the Edition again by the existing rules.

Decided here:

- **Undoing a move.** The Release's stored Edition is then still the one it was
  moved to, so it no longer counts for matching (`undoneMove`). Before, a
  Deluxe Release moved to the Anniversary edition and back took over that
  Edition's identity.
- **Changed details.** When only the details of the derived name changed, as
  from "Deluxe edition" to "Deluxe edition (20 tracks)", a renamed Edition is
  found by kind, keyword and track count, if one group and one Edition fit.
- **Taken names.** The collector may give a hidden Edition's name to another
  Edition. That removes the hidden one, since a refusal would name an Edition
  they cannot see.
- **Saving to the Unknown edition** without an ID uses a hidden one only while
  the Album shows no Edition; otherwise it asks for a reload as before.

An empty Edition disappeared from the page before too, so no view looks
different and there are no screenshots; it was not opened in the demo.

For 10: a hidden Edition keeps its rename and derived name in the database, so
decide whether its rename counts as a collector's name. The hidden Edition's
derived name is not numbered, because it is used to find it again.
For 11: the match by track count compares the stored `track_count` with the
group's, so both must count the same thing.

Seen failing first in `tests/derived-editions.test.ts`: the Release came back
to a new "Unknown edition" without the rename; the renamed Edition stayed
listed after its last Copy was removed; undoing a move between named Editions
swapped their identities; the rename was lost after a track count joined the
name; an Edition made before discovery stayed listed; and a hidden Edition's
name was refused as "already called Marigold".

The merge of `main` left the demo page test expecting 11 links where both sides
together have 12; fixed in `tests/demo-page-browser.app.test.ts`.
