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

**Status:** needs-triage

- [ ] Let callers see how many items a list had before parsing, or keep a
      placeholder for each dropped item.
- [ ] Compute offsets from the received count, and treat a dropped medium or
      Release as unknown, with tests for each case.
