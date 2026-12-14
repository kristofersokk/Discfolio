# 09: Search artists and browse discographies

**What to build:** Find artists by name or alias and browse their album-level discographies, with navigation between artist pages and shared album details.

**Blocked by:** 01: Search for albums.

**Status:** ready-for-agent

- [ ] Search offers Album and Artist tabs with Album selected initially. Artist search matches partial names and aliases, displays available identifying details and uses Enter, one-second debounce, paging, current-query protection and clear retryable errors.
- [ ] Default search text carries between tabs; switching from advanced Album search uses its artist field for Artist search and restores both advanced fields on return.
- [ ] Artist results and identifiable album artist credits, including each collaborator, open the correct MusicBrainz-ID-identified artist page. Its albums open the shared detail view; Back preserves the loaded list and position.
- [ ] The discography includes albums credited to the artist as a whole, including collaborations, but excludes links solely through band membership, production or individual track performance. It applies the album-type and pseudo-release eligibility rules used by album search.
- [ ] While the artist page is open, remaining catalog pages load automatically with visible progress and an incomplete indication. Results re-sort as they arrive, oldest release year first, alphabetically for ties, and unknown years last and alphabetically.
- [ ] Empty, incomplete and failed discographies are distinguishable; failures offer retry and catalog requests respect identification and rate limits. Browser tests cover aliases, tab state, collaboration credits, exclusions, paging, ordering, navigation and errors.
