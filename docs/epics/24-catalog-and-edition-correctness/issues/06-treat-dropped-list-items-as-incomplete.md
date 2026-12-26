# 06: Treat dropped list items as incomplete

**Type:** implementation

**What to build:** The decisions for [10/12](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/12-treat-other-dropped-list-items-as-incomplete.md), using `receivedCount` from lenient parsing. A Release dropped from a Release browse page marks discovery incomplete. A `label-info` or `release-events` list with dropped items does not replace a complete stored list. Add a test that pins the existing conservative handling of a Release Group whose `releases` lost an item, in Album search and the discography.

**Blocked by:** 03

**Status:** resolved

- [x] A test for each of the three cases.

## Answer

- **Releases.** A Release dropped from a browse page marks the page, and so the
  whole discovery run, incomplete. Only dropped items count: a page shorter than
  its limit is normal ([04](./04-measure-the-release-browse.md)).
- **Labels and release events.** A list that lost an item is unknown, like
  discs, so it never replaces a stored list, and a new Release does not store a
  partial one. It also marks discovery incomplete, so the Album is not taken for
  fresh.
- **Release Group releases.** Album search and the discography already kept such
  an Album; a test now pins it.

The concern from 03 held: one invalid required ID made the whole response a 502.
Parsing now drops only the list item whose required value was sent but invalid. A
required value that MusicBrainz did not send, as with a forgotten include, still
fails the whole response. A search or discography page that loses every item is
a 502, because it cannot say that it is incomplete.

Seen failing first: "a Release dropped from a page marks discovery incomplete
until a complete one" (discovery was complete and fresh) and "a label or release
event list with a dropped item is unknown and keeps the stored one" (the partial
label was stored), both in `tests/release-metadata.test.ts`; "a search result
with an invalid ID is dropped without the others, but not when none is left" in
`tests/musicbrainz-dropped-items.test.ts` (502 instead of 200). The pinning test
passed from the start, and failed when the count comparison in `isPseudoOnly`
was removed.

[14](./14-treat-dropped-credits-and-label-fields-as-incomplete.md) records
dropped artist credits and dropped fields inside labels and release events.
