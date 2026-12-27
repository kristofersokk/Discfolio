# 11: Count tracks in Edition names

**Type:** implementation

**What to build:** The decision for [11/11](../../11-derived-editions/issues/11-count-tracks-not-recordings-in-edition-names.md). An Edition's `track_count` and the counts in names such as "Deluxe edition (18 tracks)" and "Expanded edition (+1 track)" count tracks from the Releases, matching Release cards, instead of the recordings in the tracklist fingerprint.

**Blocked by:** 10

**Status:** resolved

- [x] A test with a Release that repeats a recording names its Edition with the track count its card shows.

## Answer

An Edition's `track_count`, and every count in a derived name, is now the track
count that most Releases with its tracklist show on their cards
(`trackCountOf` in `src/library/edition-derivation.ts`). It uses the same
`usualTrackCount` as the Edition's header on the Album page. Which Releases form
an Edition is still decided by recordings.

Decided here:

- **Releases that differ.** Releases with the same recordings can repeat
  different ones. The most common count wins, and the lowest on a tie. The
  header used to take the first one listed on a tie; it now does the same.
- **Unknown counts.** If no Release has a track count, the recordings are
  counted.
- **Expanded edition without extra tracks.** The Standard edition can repeat
  recordings and so have as many tracks. The name then has the total, as in
  "Expanded edition (18 tracks)", instead of "+0 tracks".

**Editions stored with recording counts.** Nothing marks which way a stored
Edition was counted, so matching tries both. The way that fits more of the
Album's stored Editions goes first, because the old count of one Edition can be
the new count of another. The other way stays as a fallback, since an Edition
without a group keeps its old count until its Releases come back. Names in an
existing database change when the Album's Editions are next derived, such as at
its next refresh.

A wrong match remains possible when both ways fit equally many Editions, and an
Edition without Releases has an old count equal to the new count of another
Edition that is also without a stored match.

Seen failing first in `tests/derived-editions.test.ts`: a Deluxe Release with 22
tracks was named "(20 tracks)"; an Expanded edition was named "+-2 tracks"; and
after the count changed, Editions stored with old counts swapped renames or came
back as new Editions without their rename or wish, both after a refresh and
after an undone move. In `tests/release-groups.test.ts` a tie gave 11, not 10.
