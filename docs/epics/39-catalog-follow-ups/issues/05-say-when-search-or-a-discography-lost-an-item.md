# 05: Say when search or a discography lost an item

**Type:** implementation

**What to build:** The fix for [24/21](../../24-catalog-and-edition-correctness/issues/21-say-when-search-or-a-discography-lost-an-item.md). `searchArtists`, `searchAlbums` and `browseDiscography` report that they lost items, and the Search and Artist pages say that some results could not be read. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A test with one invalid item in the answer fails first, for each of the three.
- [ ] The Search page shows a short note in its status line's style, also when the page comes from the search cache. The cache still keeps the page fresh for 24 hours, and pages cached before this change still load.
- [ ] A discography that lost an item on any page does not say that it is complete.
- [ ] The note is announced to screen readers and does not repeat for each page loaded.
