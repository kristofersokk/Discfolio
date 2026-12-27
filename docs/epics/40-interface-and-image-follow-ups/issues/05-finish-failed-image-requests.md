# 05: Finish failed image requests

**Type:** implementation

**What to build:** The fix for [32/05](../../32-image-caching-follow-ups/issues/05-finish-a-failed-image-request.md). `src/app/artist-image.tsx` and `src/app/albums/[id]/release-artwork.tsx` cancel the body of an answer they do not use, so the browser does not keep the request open. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] This covers every such answer: an error, a 404 and one that is not an image.
- [ ] `npm run shot` takes a picture of the demo's failed Artist image, `/artists/1ee18fb3-18a6-4c7f-8ba0-bc41cdd0462e`, without a timeout.
- [ ] A test checks that the body is cancelled, in both components.
