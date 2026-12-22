# 08: Count dropped list items in lenient parsing

**Type:** follow-up

Found by the code review of
[03](./03-store-and-show-discs-tracks-and-tracklist-fingerprint.md), in code
from [02](./02-validate-musicbrainz-responses-with-generated-schemas.md).
`src/catalog/musicbrainz-response.ts` drops an invalid list item, such as a
`null` medium or Release, and the callers in `src/catalog/musicbrainz.ts`
then work with the shorter list as if MusicBrainz had sent it:

- **Paging.** Next offsets are `offset + list.length` of the parsed list
  (Release browse, Release Group and Artist searches, the discography and
  eligibility browses). A dropped item makes the next page start one early
  and repeat an item.
- **Media.** A dropped `null` medium leaves the other media, so
  `mediaKnown` and `formatsKnown` can be true and vinyl counts too low,
  where a non-record medium used to make them unknown. The disc count and
  track total of 03 have the same gap.
- **Eligibility.** A dropped Release no longer marks an eligibility page
  unknown, so an Album whose other Releases are Pseudo-Releases can be
  judged ineligible.

**Blocked by:** None.

**Status:** resolved

- [x] Let callers see how many items a list had before parsing, or keep a
      placeholder for each dropped item.
- [x] Compute offsets from the received count, and treat a dropped medium or
      Release as unknown, with tests for each case.

## Answer

`src/catalog/musicbrainz-response.ts` remembers what parsing dropped and
exposes it on the parsed values: `receivedCount(list)` is the list's length
plus its dropped items, and `droppedFields(object)` names the properties
dropped from an object. Values that lost nothing answer as before, so
callers need no other changes.

In `src/catalog/musicbrainz.ts`:

- **Paging.** Every next offset (Release browse, Release Group and Artist
  searches, the discography, the artist Release browse and the eligibility
  browse) adds the received count. An empty page is an error only when
  nothing was received.
- **Discs.** A dropped disc makes the media unknown: `mediaKnown` and
  `formatsKnown` are false, the vinyl and LP counts null, and the discs,
  total and fingerprint null, as when MusicBrainz lists no media. A refresh
  keeps the stored values.
- **Tracks.** A disc that lost a track, its pregap or its data tracks has an
  unknown track count, so the Release has no total and no fingerprint, as
  when a disc lists no tracks. A refresh keeps the stored discs, total and
  fingerprint.
- **Eligibility.** An eligibility page with a dropped Release is unknown, so
  an Album whose other Releases are Pseudo-Releases is not judged
  ineligible.

Route tests in `tests/release-metadata.test.ts` (Release paging, a dropped
disc, dropped tracks, a dropped pregap and data tracks, and a refresh with
either) and `tests/musicbrainz-dropped-items.test.ts` (album and artist
search paging, discography and artist Release paging, and eligibility) use
the fake MusicBrainz server.

Follow-up [12](./12-treat-other-dropped-list-items-as-incomplete.md), on
dropped Releases in discovery and dropped labels and release events, awaits
triage.
