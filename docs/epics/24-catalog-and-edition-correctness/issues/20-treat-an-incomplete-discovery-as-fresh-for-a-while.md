# 20: Treat an incomplete discovery as fresh for a while

**Type:** follow-up

Found in the review of the epic. An Album whose discovery stays incomplete is
never fresh, because `discoverReleasePage` (`src/library/release-discovery.ts`)
stores `completedAt` only for a complete one. It does not loop, but:

- each visit to the Album repeats the whole discovery;
- the page always says that catalog results may be incomplete
  (`src/app/albums/[id]/catalog-releases.tsx`);
- Refresh album metadata always ends in "Catalog refresh is incomplete", which
  asks to retry.

Two things cause it, and neither goes away by retrying:

- an item that stays invalid in MusicBrainz's answer, which counts since
  [06](./06-treat-dropped-list-items-as-incomplete.md) (`browseReleases` in
  `src/catalog/musicbrainz.ts`);
- a Release with a medium without a format (`listCatalogReleases` in
  `src/library/editions.ts`). It did so before this epic, and is probably far
  more common, which was not measured.

**Blocked by:** 06

**Status:** needs-triage

- [ ] Decide on the fix. Suggested: store the completion time of an incomplete
      discovery too, and treat it as fresh for a shorter time, such as a day.
- [ ] Decide whether a medium without a format still counts as incomplete.
