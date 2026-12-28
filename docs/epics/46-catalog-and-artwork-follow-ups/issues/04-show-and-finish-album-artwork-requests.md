# 04: Show and finish Album artwork requests

**Type:** implementation

**What to build:** The fix for [40/11](../../40-interface-and-image-follow-ups/issues/11-show-that-a-retried-album-artwork-loads.md) and [40/13](../../40-interface-and-image-follow-ups/issues/13-finish-failed-album-artwork-requests.md). In `src/app/album-artwork.tsx`, Retry shows the Skeleton again until the answer comes, as failed Artist images and Release covers do, and an answer that is not OK has its body cancelled, as in [40/05](../../40-interface-and-image-follow-ups/issues/05-finish-failed-image-requests.md). See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] After Retry the error and its button go at once and the Skeleton shows. A second failure shows the error again.
- [ ] The focus goes where [40/03](../../40-interface-and-image-follow-ups/issues/03-keep-the-focus-when-retry-removes-its-button.md) put it, also after a second failure.
- [ ] A failed answer leaves no open request in the browser.
- [ ] An OK answer that is not an image still ends in the error with its Retry.
