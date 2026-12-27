# 17: Move a Release to the Album that lists it now

**Type:** implementation

**What to build:** The second part of [16](./16-notice-releases-that-an-album-no-longer-has.md), and the form of the note from [08](./08-move-whole-edition-copies-with-their-kind.md). When MusicBrainz moves a Release to another Release Group and both Albums are saved, discovery or refresh of the new Album fails with `UNIQUE constraint failed: catalog_releases.id`. The Release moves to the Album that lists it now instead. A Copy or wish that names it stays with its old Album and Edition, which shows the note.

**Blocked by:** 11

**Status:** ready-for-agent

- [ ] Discovering or refreshing an Album that lists a Release stored under another Album moves the Release there and finishes, and both Albums derive their Editions again.
- [ ] A Copy or wish that names the Release stays in its old Album. An Edition kept only by such Copies and wishes shows the note, now also outside the demo.
- [ ] The note has form B, which the user chose on 2026-12-27: "No Releases" stays, and a smaller line below it says why the Edition is kept: "Kept for your Copy: its Releases are no longer listed.", worded to fit a wish, or several, too.
- [ ] Tests cover the move with and without a Copy that names the Release, in discovery and in refresh.
- [ ] Screenshots of the note at 1280 and 390 wide are attached to the Answer.
