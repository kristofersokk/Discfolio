# 04: Show and finish Album artwork requests

**Type:** implementation

**What to build:** The fix for [40/11](../../40-interface-and-image-follow-ups/issues/11-show-that-a-retried-album-artwork-loads.md) and [40/13](../../40-interface-and-image-follow-ups/issues/13-finish-failed-album-artwork-requests.md). In `src/app/album-artwork.tsx`, Retry shows the Skeleton again until the answer comes, as failed Artist images and Release covers do, and an answer that is not OK has its body cancelled, as in [40/05](../../40-interface-and-image-follow-ups/issues/05-finish-failed-image-requests.md). See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] After Retry the error and its button go at once and the Skeleton shows. A second failure shows the error again.
- [x] The focus goes where [40/03](../../40-interface-and-image-follow-ups/issues/03-keep-the-focus-when-retry-removes-its-button.md) put it, also after a second failure.
- [x] A failed answer leaves no open request in the browser.
- [x] An OK answer that is not an image still ends in the error with its Retry.

## Answer

In `src/app/album-artwork.tsx`, Retry drops the failed result, so the Skeleton shows until the answer comes, and a second failure shows the error again. An answer that is not OK, or is not an image, has its body cancelled. One that is OK but not an image ends in "Artwork could not be loaded. Please retry." with its Retry, as before, now without an object URL.

Album artwork that loads after Retry, with the keyboard focus on its frame: [1280 wide](../screenshots/46-04/album-artwork-retried-1280.png), [390 wide](../screenshots/46-04/album-artwork-retried-390.png).

Seen failing first:

- "Album artwork" in `tests/retry-focus-browser.app.test.ts`: the Retry button stayed while the answer was held (timeout). The check for the Skeleton is new for the Artist image and Release cover too, which passed.
- "Album artwork: an error", "a 404" and "not an image" in `tests/failed-image-request-browser.app.test.ts`: the body was not cancelled.

No assertion was removed or weakened. The recorded answers are now filtered by the component under test, since the Album page loads two kinds of cover.

Both test files also passed on Linux. Built before epic 41 with the user's approval, because it does not touch the collection dialog.
