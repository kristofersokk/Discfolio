# 05: Say when search or a discography lost an item

**Type:** implementation

**What to build:** The fix for [24/21](../../24-catalog-and-edition-correctness/issues/21-say-when-search-or-a-discography-lost-an-item.md). `searchArtists`, `searchAlbums` and `browseDiscography` report that they lost items, and the Search and Artist pages say that some results could not be read. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A test with one invalid item in the answer fails first, for each of the three.
- [x] The Search page shows a short note in its status line's style, also when the page comes from the search cache. The cache still keeps the page fresh for 24 hours, and pages cached before this change still load.
- [x] A discography that lost an item on any page does not say that it is complete.
- [x] The note is announced to screen readers and does not repeat for each page loaded.

## Answer

**What counts.** `searchArtists`, `searchAlbums` and `browseDiscography` return `incomplete`, from `lostItems`: true when parsing dropped a whole Artist or Release Group of the page. A lost part of an item that is still listed, such as its date, does not count, because no result is missing. A page that lost all its items stays an error with Retry, as before.

**Search.** Each section says "Some artists from MusicBrainz could not be read." or the same of albums, in the look of its status line, as long as one of its loaded pages lost an item. The note is a live region of its own, because the status line is read out again with every page; its text does not change when another page loads, so it is announced once. The flag is saved with the page in the search cache, which stays fresh for 24 hours; a page saved before this has no flag and loads without the note.

**Discography.** The status line says "Discography loaded. Some albums from MusicBrainz could not be read." instead of announcing "Discography complete.", and the other messages say "Catalog loaded" instead of "Catalog complete". It appears when the last page has loaded, so once. The toast of a refresh says it too. No saved Album is marked Saved-only then, because it may be the Album that was lost.

**Demo.** The mock MusicBrainz ends the searches and the discography of Eugene Nesci with an unreadable item, and the demo page links to both.

**Tests seen failing first:** in `tests/musicbrainz-dropped-items.test.ts`, both searches and the discography had no `incomplete`; `tests/browser.app.test.ts` timed out waiting for the note and `tests/artist-browser.app.test.ts` for "Discography loaded. …". The test of a page saved without the flag passed from the start, as it guards what already worked.

**Review in the demo.** New are the lines about what could not be read:

![Search, desktop](../screenshots/39-05/search-1280.png)

![Search, mobile](../screenshots/39-05/search-390.png)

![Discography, desktop](../screenshots/39-05/discography-1280.png)

![Discography, mobile](../screenshots/39-05/discography-390.png)
