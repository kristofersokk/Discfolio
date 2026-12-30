# 02: Keep quiet when a stored cover is gone

**Type:** implementation

**What to build:** The fix for [39/10](../../39-catalog-follow-ups/issues/10-do-not-ask-for-a-retry-when-a-stored-cover-is-gone.md). When the Cover Art Archive answers 404 for a cover that Discfolio has stored, "Refresh album metadata" keeps the stored cover and counts it as no failure. `refreshArtwork` (`src/library/artwork.ts`) now sets `failed` for it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A refresh with such a 404 keeps the stored cover, says that it succeeded and asks for no retry.
- [x] Any other failed answer, a timeout or an unreadable image still makes the refresh incomplete, with or without a stored cover.
- [x] A 404 without a stored cover is no failure, as before.

## Answer

`refreshArtwork` (`src/library/artwork.ts`) no longer looks at the stored cover to decide whether it failed. Only a 404 gives no cover without a failure, so the refresh goes on quietly and the stored cover stays. This holds for the covers of the Album and of its Releases, which share the code.

Seen failing first: "a refresh succeeds without a cover at its source, and keeps a stored one" (`tests/concurrent-writes.test.ts`), where the step for the cover was incomplete after a 404 with a stored cover. The test also covers a 503 with and without a stored cover. A broken image was tested before. A timeout has no test of its own: it takes the same path as a failed connection.

Changed tests, none of which lost an assertion:

- The Album in `tests/concurrent-writes.test.ts` has a complete Artist credit, because an incomplete one makes each refresh incomplete.
- The offline artwork service in `tests/browser.app.test.ts` answers 503 instead of 404, which now means that there is no cover.

Built before epic 41 with the user's approval, because it does not touch the collection dialog.
