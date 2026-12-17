# 09: Search artists and browse discographies

**What to build:** Find artists by name or alias and browse their album-level discographies, with navigation between artist pages and shared album details.

**Type:** feature

**Blocked by:** 01: Search for albums.

**Status:** resolved

- [x] Search offers Album and Artist tabs with Album selected initially. Artist search matches partial names and aliases, displays available identifying details and uses Enter, one-second debounce, paging, current-query protection and clear retryable errors.
- [x] Default search text carries between tabs; switching from advanced Album search uses its artist field for Artist search and restores both advanced fields on return.
- [x] Artist results and identifiable album artist credits, including each collaborator, open the correct MusicBrainz-ID-identified artist page. Its albums open the shared detail view; Back preserves the loaded list and position.
- [x] The discography includes albums credited to the artist as a whole, including collaborations, but excludes links solely through band membership, production or individual track performance. It applies the album-type and pseudo-release eligibility rules used by album search.
- [x] While the artist page is open, remaining catalog pages load automatically with visible progress and an incomplete indication. Results re-sort as they arrive, oldest release year first, alphabetically for ties, and unknown years last and alphabetically.
- [x] Empty, incomplete and failed discographies are distinguishable; failures offer retry and catalog requests respect identification and rate limits. Browser tests cover aliases, tab state, collaboration credits, exclusions, paging, ordering, navigation and errors.

## Answer

- Added artist and alias search, linked album credits, and incrementally loaded
  chronological discographies with retry and return navigation.
- Verified `npm test -- --test-concurrency=1 --test-reporter=dot`,
  focused artist and existing collection browser tests, lint, formatting, and
  typechecking. Browser checks included keyboard focus, narrow-screen zoom,
  catalog request timing, and color contrast calculations.
- Independent Standards and Spec reviews identified incomplete credit handling,
  link affordances, incremental failure handling, alias coverage, and large
  discography performance. Fixed the first four and recorded the remaining
  performance improvement in [issue 17](./17-optimize-artist-discography-discovery.md).
- Production build and standalone checks passed in isolated output; a manual
  screen-reader spot check remains outstanding.
