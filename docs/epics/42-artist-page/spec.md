# 42: Artist page

Status: ready-for-agent

## Problem Statement

- Every reload fetches the Artist and the whole discography from MusicBrainz again. It is slow, and when MusicBrainz is busy the page shows an error instead of the Albums. Only the Artist image is stored.
- The page is one plain column: a large image, the name below it, and empty space beside both.
- It says nothing about the Artist beyond type and country.
- While loading, a Skeleton above the filter stands for a line of text that usually never comes.

## Solution

The Artist and discography are stored and shown at once, and updated in the background when older than 7 days. The page gets two cards: the Artist, with the image on the left and the name, menu, details and a description on the right, and the discography. The description is the introduction of the Artist's English Wikipedia article.

## User Stories

1. As a collector, I want an Artist I opened before to show at once, also after a reload or restart, so that I do not wait for MusicBrainz.
2. As a collector, I want the stored discography to stay when MusicBrainz is busy or down, so that I can still open my Albums.
3. As a collector, I want an old discography updated without asking, so that new Albums appear.
4. As a collector, I want "Refresh discography" to fetch everything now, so that I can check for a new Album.
5. As a collector, I want to read a few sentences about an Artist, so that I know who they are.
6. As a collector, I want a long description shortened with "Read more", so that the discography stays close.
7. As a reader, I want to see that the text is from Wikipedia and open the article, so that I can judge it and read on.
8. As a collector, I want no empty box or error for an Artist without a description.
9. As a collector, I want the Artist's image, name and details together, as on the Album page, so that the page is easy to scan.
10. As a phone user, I want the same content in a layout that fits.
11. As a collector, I want no placeholder for something that does not come.

## Implementation Decisions

- **Stored discography:** a complete one is stored with the Artist's details, the Albums, what is known of their eligibility, and when it was completed. The server stores what it received from MusicBrainz, never a list sent by the browser.
- An unfinished first load is not stored and starts over. An update replaces the stored discography in one write when its last page has arrived, so the old one stays until then.
- A discography that lost unreadable items is stored too, and the notice from [39/05](../39-catalog-follow-ups/issues/05-say-when-search-or-a-discography-lost-an-item.md) is stored and shown with it.
- A stored one is fresh for 7 days. An older one is shown, and the visit updates it in the background. Nothing is polled, and stored ones do not expire.
- A failed background update leaves the page as it is, and the next visit tries again. A refresh the user asked for reports its result and offers Retry as now.
- **Artist description:** found through the Artist's Wikidata item, which must name the same MusicBrainz ID, as for the Artist image. Its link to the English Wikipedia gives the article, and Wikipedia's API gives the introduction as plain text.
- The whole introduction is stored unchanged with the article's title and link. The page only cuts it off visually, so the text is not altered. The credit names Wikipedia, linked to the article, and the licence CC BY-SA 4.0, linked too. These links stand by the text, as the Artist image's do, because the licence asks for them.
- That an Artist has no article is stored as well. Both are fetched again with the discography's update or refresh. A failure shows nothing, keeps what is stored, and the next visit tries again.
- The services' addresses can be set for tests, as those of Wikidata and Commons.
- Other sources were turned down: Spotify has no biography in its API and forbids storing one, TheAudioDB does not say where its texts come from or under what licence, Last.fm needs a key from every user, MusicBrainz has only editors' notes, and Discogs forbids storing its data (see [ADR 0004](../../adr/0004-musicbrainz-only-catalog.md)).
- **Layout:** the round starts from the Album page's top card. The discography keeps its filter and sort.
- The status line stays for screen readers, for messages, and for the focus that [40/03](../40-interface-and-image-follow-ups/issues/03-keep-the-focus-when-retry-removes-its-button.md) moves there. Only its Skeleton goes.
- The stored data needs new tables, so the baseline migration changes in place and local databases are recreated.

## Testing Decisions

- Tests check what is shown, stored and requested, not how.
- No new seams. Storing and updating are tested through the server functions with a test database and a fake catalog, as in `tests/search-cache.test.ts`. The description is tested through its module with controlled answers, as in `tests/artist-image.test.ts`.
- The page is tested in browser tests that hold the app's API answers, as in `tests/artist-browser.app.test.ts`.

## Out of Scope

- Descriptions in other languages, and a second source. That can be added once it is known how many Artists lack one.
- Editing a description.
- Descriptions of Albums.
- Filters by details, such as Album type, on the discography.

## Further Notes

Decided with the user in the grilling session of 2026-12-27. The sources were checked that day: for The Shins, Wikipedia returned two paragraphs of plain text. The terms of Last.fm could not be read, as its site refuses automated requests. The epic waits for [39](../39-catalog-follow-ups/spec.md) and [40](../40-interface-and-image-follow-ups/spec.md), which change the same page.
