# 21: Say when search or a discography lost an item

**Type:** follow-up

Found in the review of the epic by reading the code; plausible, but not
confirmed by a run. Since
[06](./06-treat-dropped-list-items-as-incomplete.md) an invalid list item is
dropped and Release discovery counts as incomplete. `searchArtists`,
`searchAlbums` and `browseDiscography` (`src/catalog/musicbrainz.ts`) drop an
invalid Album or Artist with only a `console.warn`:

- the discography can still say that it is complete;
- a search page that lost an item is cached as fresh for 24 hours
  (`src/catalog/search-cache.ts`).

**Blocked by:** 06

**Status:** needs-triage

- [ ] Confirm it with a mock answer that has one invalid item.
- [ ] Decide on the fix. Suggested: pass `lostItems` on as an incomplete flag,
      which the search and discography pages show and the search cache respects.
