# 01: Search without cache controls

**Type:** implementation

**What to build:** Search drops "Clear cached searches" and both "Refresh … results" buttons; submitting a query, even an unchanged one, fetches fresh results; a muted line says when the shown results were saved. Unused clear-cache code is removed.

**Blocked by:** None

**Status:** resolved

- [x] Browser tests cover resubmitting an unchanged query and the saved line.
- [x] No cache buttons remain.
- [x] Screenshots at 1280 and 390 wide are attached to the Answer.

## Answer

Search has one button. The line above each section's results carries the saved time, the background refresh and its failure.

**Design round (2026-12-27).** Candidate A put the saved time in each section's count line; candidate B put one line for both sections under the form. The user chose [A](../screenshots/20-01/20-01-round-candidate-a.png), with these decisions:

- The line reads "2 albums found · Saved results from 2 days ago". "Loaded saved results." and "Showing stale cached results." are gone.
- During a background refresh the line keeps its text and adds the Spinner with "Refreshing". The skeleton cards below the results stay, unlike in the candidate's picture.
- When the refresh fails, the results stay and the line says "Could not refresh" with Retry.

**Chosen while building, not discussed with the user:**

- A live answer shows no saved time.
- Pages saved at different times show the oldest saved time.
- Submitting the form asks for fresh results; typing without submitting still accepts saved ones after the one-second delay. A submit with results on screen shows the same "Refreshing" line, and Search shows its Spinner.
- Retry repeats the request that failed.
- After a failed refresh, "Load more" stays available. Only a failed "Load more" hides it.
- A saved search without matches shows its saved time too: "No albums found · Saved results from 10 minutes ago".

`DELETE /api/search/cache` and `clearSearchCache` are removed. Only the Search page and one part of `tests/search-cache.test.ts` used them; that part and the mentions in `docs/api.md` and the user guide are gone too.

Submitting a new query while MusicBrainz is down no longer shows results saved earlier for it: [04](./04-enter-hides-saved-results-when-musicbrainz-fails.md).

Tests seen failing first: in `tests/browser.app.test.ts`, "search says when its results were saved and has no cache controls" timed out waiting for the "Saved results from 2 days ago · Refreshing" line, and "search results show skeleton rows…" for "1 artist found"; `tests/time-ago.test.ts` failed on the missing module. The later steps of the first test (failed refresh, unchanged query, Retry) were not reached in that failing run.

Screenshots from the demo, with the saved times set and the refresh held or failed in the browser:

- saved: [1280](../screenshots/20-01/20-01-saved-1280.png), [390](../screenshots/20-01/20-01-saved-390.png)
- refreshing: [1280](../screenshots/20-01/20-01-refreshing-1280.png), [390](../screenshots/20-01/20-01-refreshing-390.png)
- failed: [1280](../screenshots/20-01/20-01-failed-1280.png), [390](../screenshots/20-01/20-01-failed-390.png)
