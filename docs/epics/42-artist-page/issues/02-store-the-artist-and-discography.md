# 02: Store the Artist and discography

**Type:** implementation

**What to build:** An Artist page that was loaded completely once shows its Artist and discography from the database, and updates them in the background when they are older than 7 days. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] After a complete load, a reload and a restart of the app show the page without a MusicBrainz request for the Artist or its Albums.
- [x] A stored discography older than 7 days is shown at once and updated in the background. New Albums appear and vanished ones go when the update is complete, and the page does not jump.
- [x] While MusicBrainz is busy or down, a stored discography stays, without an error for the background update, and the next visit tries again.
- [x] "Refresh discography" updates at any age, reports its result, and keeps the stored discography when it fails or is interrupted.
- [x] An unfinished first load stores nothing, and an update is stored in one write.
- [x] A stored discography shows the same Albums, eligibility and notice about unreadable items as the load that stored it.
- [x] Two visits at the same time do not mix their pages. The Answer says how that is ensured.
- [x] The user guide says what is stored and for how long it is fresh.

## Answer

A new table, `artist_discographies`, holds one row per Artist: name, disambiguation, type, country, the Albums, the IDs of hidden Albums, whether an Album was lost, and when the load was completed. The [API](../../../api.md), [database guide](../../../database.md) and [user guide](../../../user-guide.md#artist-pages-and-offline-use) describe it.

- **Reading:** `/api/artists/{id}` answers from the row when there is one, with the time until it needs an update, and asks MusicBrainz for nothing. Otherwise, or with `refresh=1`, it gets the Artist from MusicBrainz and starts a load.
- **Writing:** the server keeps a load's pages in memory and writes the row once, with the last page (`src/library/discography-store.ts`). An unfinished load leaves nothing behind. It is forgotten 30 minutes after its last page, and the page then starts over by itself.
- **Two visits at the same time:** every load has a random ID that the browser sends with each page request, and the server collects pages per ID. Only a complete chain, from offset 0 to the last page of the same load, is stored, so pages of two visits never mix. When both finish, the one that began later stays, also when it finishes first. The evidence from Artist Releases in `src/catalog/musicbrainz.ts` is still shared by the visits to an Artist: it only says that an Album has an eligible Release, which is true for both, so that file did not change.
- **The same result as the load:** the server and the page merge pages with the same function (`src/library/discography-pages.ts`).
- **Background update:** the page collects the new pages unseen and swaps them in one step. When the list begins above the window, the Albums in view keep their place and nothing is animated. At the top of the page the changes are animated as usual.

Decisions the ticket left open:

- A refresh and an update also fetch the Artist's details again, which costs one request more than before.
- An Album known to have only Pseudo-Releases stays hidden after an update that no longer knows its status, as the page already did on a refresh.
- Eligibility saved for a saved Album is newer than a stored discography and wins over it. When a page's eligibility could not be saved, that discography is therefore not stored.
- A discography that lost an Album is fresh for 7 days too, as the spec makes no exception.

**Changed after the review of the epic:**

- A discography that changes at MusicBrainz between two pages was stored for 7 days with an Album missing. Nothing is stored now when the pages have different totals, or when an Album is on two of them. The last page says so in `changed`. A first load or a refresh still shows what it got and is updated in the background once. If that update meets a change too, the page stays as it is until the next visit.
- A load that began earlier and ended later replaced a newer discography. It is not stored now. The loads are compared by when they began, not with the time the stored one was completed, because when two loads overlap, the one that began later has the newer pages, whichever ends first.
- Left as it is: an update starts from the first page at every visit until one is complete, as the spec allows.

Tests seen failing for these: four in `tests/stored-discography.test.ts`, in which the incomplete or older discography was stored, and "an update that met a change at MusicBrainz shows nothing" and "a first load that met a change is updated once, and not without end" in `tests/stored-discography-browser.app.test.ts`.

**For 03 and 04:** the stored details are those the Artist card shows. 04 can fetch the description where `openArtist` starts a load, which is when an update or a refresh begins, and store it in a table or columns of its own.

**Look:** unchanged. Checked in the demo, opened from storage: [1280](../screenshots/42-02/stored-1280.png), [390](../screenshots/42-02/stored-390.png).

**Tests seen failing first:**

- `tests/stored-discography.test.ts`: 9 of 10 failed, because the Artist's answer had no `discography` or `load`, an unknown load was not refused, and the table did not exist. "Pages without a load, or with a page missing, store nothing" passed from the start, as nothing was stored then.
- `tests/stored-discography-browser.app.test.ts`: the stored Albums never appeared. "A load that the server no longer has starts over by itself" was cut off by the time limit then, so it was seen failing later, with the restart taken out. The two "without a jump" tests also failed with the position correction taken out: the first Album in view moved by up to 184 px.

**Changed tests:** in `tests/artist-browser.app.test.ts` no assertion was removed or weakened. The mocked addresses accept `load` and `refresh=1`, and the stored discography is deleted before the two parts that need an unfinished load. A new part opens the stored page with MusicBrainz down. After the review, a full check failed once with "database is locked" when the test deleted the stored discography while the app was writing; the test now waits up to 5 seconds for the app.

**Full check:** every test passed. `build` failed once because Google Fonts could not be reached, and `test:standalone` with it. Both passed when run again on the same files.

**Not checked:** a real restart of the app. The test empties the server's memory instead and reads from the database. Keeping the place was only tested in Chromium.

**Found on the way:** [06](./06-remember-that-an-artist-has-no-image.md): an Artist without an image is still looked up in MusicBrainz at every reload.
