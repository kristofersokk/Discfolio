# 07: Measure the Release browse against MusicBrainz

**Type:** follow-up

Found while building [03](./03-store-and-show-discs-tracks-and-tracklist-fingerprint.md).
Release discovery and the release phase of a metadata refresh now browse up
to 100 Releases per request with every track and recording
(`inc=recordings media labels artist-credits release-groups`). Both pass
`bounded`, so each page must arrive within the 8-second
`REFRESH_REQUEST_BUDGET` in `src/catalog/musicbrainz.ts`, a budget set for 25
search results without tracks. A page of 100 Releases with their recordings
can be a few megabytes. The live service was mostly answering 503 while 03
was built, so its timing was not measured. The five-Release page of
_THIS MUSIC MAY CONTAIN HOPE._ was 93 KB.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Time the browse for an Album with many Releases, such as a popular
      reissued album, and check whether MusicBrainz shortens pages that
      include recordings.
- [ ] Raise the budget for this request, lower the page size, or keep both,
      based on the measurement.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/04](../../24-catalog-and-edition-correctness/issues/04-measure-the-release-browse.md), which resolves this issue.
