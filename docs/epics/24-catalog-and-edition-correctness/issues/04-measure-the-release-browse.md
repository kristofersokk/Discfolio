# 04: Measure the Release browse

**Type:** implementation

**What to build:** The work of [10/07](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/07-measure-the-release-browse-against-musicbrainz.md). Time a live Release browse (`inc=recordings media labels artist-credits release-groups`, 100 per page) for an Album with many Releases, such as a popular reissued album, and check whether MusicBrainz shortens pages that include recordings. Then raise this request's budget above the 8-second `REFRESH_REQUEST_BUDGET`, lower its page size, or both. Needs network; respect the MusicBrainz rate limit. Resolve 10/07 with this ticket.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The Answer records the Albums tried, page sizes, response sizes and times.
- [ ] The budget or page size is set from the measurement, with a test of the chosen value where it is used.
- [ ] 10/07 is resolved.
