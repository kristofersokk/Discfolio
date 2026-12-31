# 03: Take cancelled searches out of the queue

**Type:** implementation

**What to build:** The fix for [39/14](../../39-catalog-follow-ups/issues/14-do-not-let-abandoned-searches-hold-up-a-new-one.md). An Artist or Album search whose request was cancelled leaves the MusicBrainz queue (`request` in `src/catalog/musicbrainz.ts`) when its turn has not come. One that was already sent finishes, and its results are saved. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Checked first and named in the Answer: the `signal` of a route's request aborts when the browser cancels it, in `npm run dev` and in the standalone server.
- [x] A test fails first: with one search running and two cancelled ones waiting, the next search is the next request to MusicBrainz.
- [x] A cancelled search that was sent finishes and is saved in the search cache. When it gets a busy answer, it is not tried again.
- [x] Requests to MusicBrainz stay at least a second apart, and other callers of the queue behave as before.
- [x] A cancelled search is not logged as an error.

## Answer

Checked first: `request.signal` aborts when the browser cancels, in both servers. A temporary route logged its signal while a page in Chromium started a fetch to it and aborted that after 3 seconds. The signal aborted at once, with `ResponseAborted`, in `npm run dev` and in the standalone server of `npm run build`.

The search routes pass their signal through the search cache to `request` (`src/catalog/musicbrainz.ts`), which looks at it once: right before each try is sent. So a cancelled search is dropped when its turn comes, without taking a second of the queue, and is not tried again after a busy answer. The fetch itself does not get the signal, so a search that was sent finishes and is saved. Callers that pass no signal behave as before.

A dropped search ends with a `CatalogError` of status 499, which the routes and the cache do not log. A sent search that then fails to reach MusicBrainz is still logged, cancelled or not, because that is a real failure.

Seen failing first, in `tests/cancelled-searches.test.ts`:

- "a new search is the next request when the searches waiting before it were cancelled": both cancelled searches were sent before the new one. It also checks the second between requests and that nothing is logged.
- "a cancelled Artist search is saved when it was sent and dropped when it was not", and the same for Album: the waiting search was sent and answered 200 instead of 499.
- "a cancelled search that gets a busy answer is not tried again": it was sent a second time.

No test was removed or weakened.

Built before epic 41 with the user's approval, because it does not touch the collection dialog.
