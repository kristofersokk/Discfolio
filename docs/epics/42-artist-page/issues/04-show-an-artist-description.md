# 04: Show an Artist description

**Type:** implementation

**What to build:** The Artist card shows the introduction of the Artist's English Wikipedia article, shortened with "Read more" and credited, in the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 02, 03

**Status:** resolved

- [x] The article is found through a Wikidata item that names the Artist's MusicBrainz ID. An item that names another ID is not used.
- [x] The introduction is stored unchanged as plain text with the article's title and link, and later visits ask no service for it.
- [x] That there is no Wikidata item, no English article or no introduction is stored, and the page then shows no description and no empty space for it.
- [x] It is fetched again when the discography is updated or refreshed. A failure of any service shows no error, keeps the stored text, and is tried again on the next visit.
- [x] A description that waits or fails delays neither the name, the image nor the discography.
- [x] "Read more" and "Show less" appear only when the text is cut off, and work by keyboard and screen reader.
- [x] The credit links to the article and to the CC BY-SA 4.0 licence.
- [x] The demo has an Artist with a long description and one without, linked from `/demo`.
- [x] The roadmap no longer lists Artist descriptions and images as deferred, and the user guide and the development guide describe the description and its service address.

## Answer

The Artist card shows the introduction of the English Wikipedia article, cut to four lines with "Read more", and the 10px credit with links to the article and the licence. It is built as [01](./01-choose-the-artist-page-layout.md) chose it, and no part had to differ.

**How it is found.** The Artist's MusicBrainz links now come with the Artist's own request (`inc=url-rels`) and are shared by the image and the description, so a page load costs MusicBrainz no extra request. `src/catalog/artist-description.ts` follows them to Wikidata and Wikipedia. The page asks `/api/artists/[id]/description` for a description that is due, and gets a stored one with the Artist. It is stored in `artist_descriptions`, where a row without a text means that there is none.

**Choices the design left open**

- The Skeleton lines stand until the lookup ends, at most 3 seconds. A text that arrives later still appears. An Artist whose description was not found shows no Skeleton when the visitor returns from an Album.
- When the text arrives or the Skeleton goes, the discography moves on a phone or tablet, where the text stands above it. If the list already begins above the window, the Albums in view stay in place.
- "Show less" scrolls to the start of the text if that is above the window. An opened text is still open on return from an Album.
- Paragraphs stand 0.75rem apart, and that gap counts inside the four lines.
- An article that only redirects has no introduction of its own and counts as no description.

**Changed after the review of the epic**

- Two visits at once each asked Wikidata and Wikipedia. They now share one lookup on the server, which goes on when one of the visitors leaves.
- An answer of more than 4 MB from Wikidata, Commons or Wikipedia is not read further and counts as a failure.
- An introduction of more than 20,000 characters counts as no description, because every opening of the page sends it and the text may not be cut off. Of 20 well-known musicians, asked on 2027-01-01, Johann Sebastian Bach has the longest one, with 4,306 characters.
- An unreadable MusicBrainz link or MusicBrainz ID at Wikidata was stored as "no description". It is a failure now, as [06](./06-remember-that-an-artist-has-no-image.md) describes.
- A failed lookup kept its request open in the browser, because the page did not read the answer. It cancels it now, as [40/05](../../40-interface-and-image-follow-ups/issues/05-finish-failed-image-requests.md) does for images. "A failure shows nothing, keeps the text, and is tried again" in `tests/artist-description-browser.app.test.ts` was seen failing for it.
- `tests/artist-browser.app.test.ts` failed at times, because its MusicBrainz sent an Artist without the list of links. The app then looked for the description at every visit, also where the test expects no request. The list is sent now, empty, and the test checks that no description is due.

Tests seen failing for the first four, in `tests/stored-artist-lookups.test.ts`: the new cases of "keeps the description, and the next visit tries again" and "that there is no description is stored", "lookups of a description at the same time ask each service once" and "an answer without an end is not read to it".

**Requests checked against the live services**, on 2027-01-01 with the User-Agent `generic-client/1.0`:

- Wikidata `wbgetentities` with `props=claims|sitelinks/urls` and `sitefilter=enwiki`: Q58391 and Q12377012 name an English article, Q102045831 has `sitelinks: {}`, Q99999999999 is `no-such-entity`, and the merged Q12433172 is answered with the ID Q1299.
- Wikipedia `prop=extracts|info` with `exintro=1`, `explaintext=1` and `inprop=url`: "The Shins", "Ringo Starr" and "Raye" give plain text with a line break between paragraphs, a missing article gives `missing: true`, and the redirects "Steveland Morris" and "Raye (singer)" give an empty text.
- The code read these saved answers correctly. MusicBrainz answered 503 at the one try, and the app itself was not run against the live services.

**Demo:** RAYE has the real introduction of the article ["Raye"](https://en.wikipedia.org/wiki/Raye), revision 1394291350, CC BY-SA 4.0. Tom Misch has none. Both are linked from `/demo`. RAYE's image in the pictures below is cut from 01's picture, and its Commons link is made up.

**Pictures:** shortened at [1280](../screenshots/42-04/shortened-1280.png), [768](../screenshots/42-04/shortened-768.png) and [390](../screenshots/42-04/shortened-390.png); opened at [1280](../screenshots/42-04/opened-1280.png) and [390](../screenshots/42-04/opened-390.png); without a description at [1280](../screenshots/42-04/none-1280.png) and [390](../screenshots/42-04/none-390.png); [keyboard focus](../screenshots/42-04/focus-1280.png); [32px text](../screenshots/42-04/shortened-1280-32px.png).

**Tests seen failing first**

- `tests/stored-artist-lookups.test.ts`: 20 of 35 failed, as no description was answered and unreadable answers were not refused.
- `tests/artist-description-browser.app.test.ts`: all 12 parts written first failed, with no text, button or lookup.
- "returning from an Album finds the same place after a failure", in the same file: the Albums came back 105px too low, because the Skeleton stood again. The first full check found this through `tests/artist-browser.app.test.ts`. The part "while it is looked for" failed on the first version of the fix: an answer that came while the page was being left removed the Skeleton but kept the old position.
- Not seen failing: "lookups at the same time ask for the links once", and the new assertions for the demo page and the test server.

**Changed assertions:** the loading page has 7 Skeletons instead of 3, and the demo page has 19 links instead of 18, 4 of them to Artists instead of 3. No assertion was removed.

**Not checked:** a real screen reader (the button's role, name and `aria-expanded` are), 200% browser zoom (32px text was), and browsers other than Chromium.

**Full check**, for 04, 06 and 08 together: the first run failed on the position after returning from an Album, described above. After the fix, all 11 checks of `npm run check` passed.
