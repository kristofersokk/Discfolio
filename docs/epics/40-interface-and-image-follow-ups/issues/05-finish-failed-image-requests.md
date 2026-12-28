# 05: Finish failed image requests

**Type:** implementation

**What to build:** The fix for [32/05](../../32-image-caching-follow-ups/issues/05-finish-a-failed-image-request.md). `src/app/artist-image.tsx` and `src/app/albums/[id]/release-artwork.tsx` cancel the body of an answer they do not use, so the browser does not keep the request open. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] This covers every such answer: an error, a 404 and one that is not an image.
- [x] `npm run shot` takes a picture of the demo's failed Artist image, `/artists/1ee18fb3-18a6-4c7f-8ba0-bc41cdd0462e`, without a timeout.
- [x] A test checks that the body is cancelled, in both components.

## Answer

Both image components now cancel the body of an answer they do not use: an error, a 404 and one that is not an image. The Artist image also cancels one whose credit cannot be read. The look is unchanged.

`tests/failed-image-request-browser.app.test.ts` was seen failing in all seven of its cases before the fix, each on an answer whose body was not cancelled. `npm run shot` took the picture of the demo's failed Artist image without a timeout.

The Album artwork has the same flaw and is recorded as [13](./13-finish-failed-album-artwork-requests.md).
