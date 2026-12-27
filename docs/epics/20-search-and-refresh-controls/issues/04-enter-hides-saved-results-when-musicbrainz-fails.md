# 04: Pressing Search hides saved results when MusicBrainz fails

Status: resolved

Typing a new query and pressing Enter before the one-second typing delay asks only for fresh results. If MusicBrainz is unavailable, the sections show the error and Retry, although the server may still have saved results for that query. Before 20/01, Enter showed them. Waiting for the typing delay still does.

Possible fix: when a submitted search fails and its section shows no results, load the saved page and show it with "Could not refresh" and Retry.

Found while building 20/01; it follows from the spec's "submitting the form always asks for fresh results".

## Answer

The user decided on 2026-12-27 that a failed submit falls back to the saved results for its query, with their saved time and "Could not refresh" with Retry. Without saved results the error shows as before.

- The server does the fallback: when a search with `refresh=1` fails and the page is saved, the response is the saved page with `refreshFailed: true` and status 200. A second request from the page would have asked MusicBrainz again when nothing is saved.
- The Search page shows that page only when the section has no results yet. Results already on the page stay as they are, including those from "Load more".
- What is saved, and for how long, is unchanged. `docs/api.md` and the user guide describe the fallback.

Tests seen failing first: "a failed submit falls back to saved results" in `tests/browser.app.test.ts` timed out waiting for "1 artist found · Saved results from 2 days ago · Could not refresh Retry", and `tests/search-cache.test.ts` got status 502 instead of 200. The throttling part of `tests/album-search.test.ts` now searches for a query without a saved page, because the old one falls back.

Screenshots from the demo, with the server's fallback answer set in the browser: [1280](../screenshots/20-04/20-04-submit-failed-1280.png), [390](../screenshots/20-04/20-04-submit-failed-390.png).
