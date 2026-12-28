# 03: Take cancelled searches out of the queue

**Type:** implementation

**What to build:** The fix for [39/14](../../39-catalog-follow-ups/issues/14-do-not-let-abandoned-searches-hold-up-a-new-one.md). An Artist or Album search whose request was cancelled leaves the MusicBrainz queue (`request` in `src/catalog/musicbrainz.ts`) when its turn has not come. One that was already sent finishes, and its results are saved. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Checked first and named in the Answer: the `signal` of a route's request aborts when the browser cancels it, in `npm run dev` and in the standalone server.
- [ ] A test fails first: with one search running and two cancelled ones waiting, the next search is the next request to MusicBrainz.
- [ ] A cancelled search that was sent finishes and is saved in the search cache. When it gets a busy answer, it is not tried again.
- [ ] Requests to MusicBrainz stay at least a second apart, and other callers of the queue behave as before.
- [ ] A cancelled search is not logged as an error.
