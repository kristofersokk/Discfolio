# 17: Move a Release to the Album that lists it now

**Type:** implementation

**What to build:** The second part of [16](./16-notice-releases-that-an-album-no-longer-has.md), and the form of the note from [08](./08-move-whole-edition-copies-with-their-kind.md). When MusicBrainz moves a Release to another Release Group and both Albums are saved, discovery or refresh of the new Album fails with `UNIQUE constraint failed: catalog_releases.id`. The Release moves to the Album that lists it now instead. A Copy or wish that names it stays with its old Album and Edition, which shows the note.

**Blocked by:** 11

**Status:** resolved

- [x] Discovering or refreshing an Album that lists a Release stored under another Album moves the Release there and finishes, and both Albums derive their Editions again.
- [x] A Copy or wish that names the Release stays in its old Album. An Edition kept only by such Copies and wishes shows the note, now also outside the demo.
- [x] The note has form B, which the user chose on 2026-12-27: "No Releases" stays, and a smaller line below it says why the Edition is kept: "Kept for your Copy: its Releases are no longer listed.", worded to fit a wish, or several, too.
- [x] Tests cover the move with and without a Copy that names the Release, in discovery and in refresh.
- [x] Screenshots of the note at 1280 and 390 wide are attached to the Answer.

## Answer

`listCatalogReleases` (`src/library/editions.ts`), which both discovery and
refresh use, moves a Release that is stored under another Album, and derives
both Albums' Editions in the same transaction. No schema change was needed.

- **When it moves.** Each listed Release names its own Release Group, and only
  if that is the browsed Album does the Release move there. So a list that lacks
  a Release moves nothing, and two Albums that both list one, as after a merge
  of Release Groups could happen, settle on the Album MusicBrainz names. If the
  answer lacks the Release Group, the Release stays and the discovery counts as
  incomplete, so it is tried again.
- **Copies and wishes** that name the Release stay in the old Album and Edition,
  and join the Release again if it comes back.
- **A collector's move** of the Release is kept in the old Album and applies
  again if the Release comes back. Until then it does not count in the new
  Album, and does not stop the collector from deleting an Edition they made. A
  move made in the new Album replaces it, since a Release has one at most.
- **Its cover** is stored by Release, so it goes along.
- **The note** (form B) is worded by what the Edition holds: "Kept for your
  Copy", "Copies", "wish", "wishes", or "Copy and wish"
  (`src/library/edition-presentation.ts`). As in 08, it also shows when the
  Edition holds a whole-Edition Copy or wish beside one that names a Release.

A Copy of a moved Release is not shown in the new Album, nor named in an old
Edition that still has Releases: [18](./18-show-a-copy-whose-release-moved-to-another-album.md).

Demo: McCartney III, linked from `/demo`. Screenshots:
[1280](../screenshots/24-17/unlisted-note-1280.png),
[390](../screenshots/24-17/unlisted-note-390.png).

Seen failing first in `tests/release-album-move.test.ts`: every test that moves
a Release, in discovery and in refresh, failed with
`UNIQUE constraint failed: catalog_releases.id`. `tests/unlisted-edition-browser.app.test.ts` timed out waiting for the new note
on the old card. The wordings in `tests/unlisted-edition-note.test.ts` were
written after the function and not seen failing.
