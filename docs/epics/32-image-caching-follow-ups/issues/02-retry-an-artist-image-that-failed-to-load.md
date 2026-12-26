# 02: Retry an Artist image that failed to load

**Type:** implementation

**What to build:** When the Artist image service cannot be reached, or the image cannot be shown, the Artist page says "Artist image could not be loaded." with a "Retry Artist image" button instead of the placeholder for an Artist with no image. Retry shows the loading Skeleton, then the image and its credit once it loads. The Artist image view tells missing, failed and ready apart, as the Release cover view does. See the [spec](../spec.md). The fix for [19/06](../../19-external-image-caching/issues/06-retry-a-portrait-that-failed-to-load.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A 503, another failed response, a response that is not an image or lacks a valid credit, a network error, or an image that cannot be decoded shows the error and a shared `Button` to retry.
- [ ] Retry after the service recovers shows the image with its credit.
- [ ] A 404 still shows the placeholder, with no Retry.
- [ ] Only a ready image is kept in the client image cache.
- [ ] Screenshots of the error with its Retry button, at 1280 and 390 wide, are attached to the Answer.
