# 04: Show an Artist description

**Type:** implementation

**What to build:** The Artist card shows the introduction of the Artist's English Wikipedia article, shortened with "Read more" and credited, in the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 02, 03

**Status:** ready-for-agent

- [ ] The article is found through a Wikidata item that names the Artist's MusicBrainz ID. An item that names another ID is not used.
- [ ] The introduction is stored unchanged as plain text with the article's title and link, and later visits ask no service for it.
- [ ] That there is no Wikidata item, no English article or no introduction is stored, and the page then shows no description and no empty space for it.
- [ ] It is fetched again when the discography is updated or refreshed. A failure of any service shows no error, keeps the stored text, and is tried again on the next visit.
- [ ] A description that waits or fails delays neither the name, the image nor the discography.
- [ ] "Read more" and "Show less" appear only when the text is cut off, and work by keyboard and screen reader.
- [ ] The credit links to the article and to the CC BY-SA 4.0 licence.
- [ ] The demo has an Artist with a long description and one without, linked from `/demo`.
- [ ] The roadmap no longer lists Artist descriptions and images as deferred, and the user guide and the development guide describe the description and its service address.
