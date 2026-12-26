# 08: Move whole-Edition Copies with their kind

**Type:** implementation

**What to build:** The decision for [11/05](../../11-derived-editions/issues/05-tell-apart-a-kept-emptied-edition.md). A whole-Edition Copy or wish (see the glossary) of a Standard or Unknown edition follows its kind: when its Edition is left without Releases, or loses its kind, and another Edition holds that kind, derivation moves the Copy or wish there and removes the emptied Edition. A Copy or wish that names a Release stays with that Release's Edition; an Edition kept only by such Copies and wishes shows a note that its Releases are no longer listed. An Album never shows two Editions with the same name.

**Blocked by:** 07

**Status:** resolved

- [x] Tests for both cases in 11/05: two of a kind, and a whole-Edition Copy whose Standard group becomes Unknown.
- [x] A test that a Copy naming a vanished Release keeps its Edition with the note.

## Answer

In `deriveEditions` (`src/library/edition-derivation.ts`):

- **Following the kind.** A whole-Edition Copy or wish means the kind its
  Edition had before this derivation. If a group of that kind (Standard or
  Unknown) has another Edition now, the entry moves there, and the emptied
  Edition is removed by the delete of [07](./07-remove-unreferenced-editions-in-one-statement.md).
  If no group has the kind, the entry stays. Copies and wishes of named,
  Expanded and collector-made Editions never move.
- **Meeting entries.** Every Copy is kept. Two wishes that meet on one Edition
  become one for the Formats of both, or for any Format if one was.
- **Names.** A derived Edition that no group holds, but that is still used, is
  numbered when a group's Edition has its name: "Standard edition 2",
  "Anniversary edition 2". Only derived names are compared; names the collector
  chose are left to [10](./10-tell-derived-names-apart-from-collector-names.md).
- **The note.** The Edition card shows "Its Releases are no longer listed." in
  place of the Formats line when the Edition has no Releases and a Copy or wish
  names a Release that the Album no longer has (`releasesUnlisted` in the
  selections response). An emptied Edition kept only by whole-Edition entries
  still shows "No Releases".

Nothing in the app takes a Release out of an Album yet, so outside the demo the
note does not show: a Release that MusicBrainz removes stays stored, and one it
moves to another saved Album fails there. That is
[16](./16-notice-releases-that-an-album-no-longer-has.md). The test and the demo
make the state by giving the Release's row to another Album.

Demo: McCartney III, linked from `/demo`. Screenshots:
[1280](../screenshots/24-08/unlisted-note-1280.png),
[390](../screenshots/24-08/unlisted-note-390.png). The form of the note waits for
the user's confirmation.

Seen failing first in `tests/derived-editions.test.ts`: the emptied Unknown
edition stayed beside a second one; an any-Format wish did not join; the Copy
of a Standard group that became Unknown showed as Unknown; an emptied
Anniversary edition shared its name; and the note's flag was missing for the
Copy naming a Release that left. `tests/unlisted-edition-browser.app.test.ts`
timed out waiting for the note without the card change.
