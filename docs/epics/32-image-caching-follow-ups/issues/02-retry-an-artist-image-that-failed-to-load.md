# 02: Retry an Artist image that failed to load

**Type:** implementation

**What to build:** When the Artist image service cannot be reached, or the image cannot be shown, the Artist page says "Artist image could not be loaded." with a "Retry Artist image" button instead of the placeholder for an Artist with no image. Retry shows the loading Skeleton, then the image and its credit once it loads. The Artist image view tells missing, failed and ready apart, as the Release cover view does. See the [spec](../spec.md). The fix for [19/06](../../19-external-image-caching/issues/06-retry-a-portrait-that-failed-to-load.md).

**Blocked by:** None

**Status:** resolved

- [x] A 503, another failed response, a response that is not an image or lacks a valid credit, a network error, or an image that cannot be decoded shows the error and a shared `Button` to retry.
- [x] Retry after the service recovers shows the image with its credit.
- [x] A 404 still shows the placeholder, with no Retry.
- [x] Only a ready image is kept in the client image cache.
- [x] Screenshots of the error with its Retry button, at 1280 and 390 wide, are attached to the Answer.

## Answer

`ArtistImage` tells loading, missing, failed and ready apart, as `ReleaseArtwork` does. Failed shows "Artist image could not be loaded." with a "Retry Artist image" `Button`, in the look of a failed Release cover at the Artist image's size. Only a ready image enters the client image cache, and one that cannot be decoded is dropped from it.

The server hid real outages, so the view alone would never have shown Retry: `getArtistImage` turned every loader error into a missing image (404), and `loadVerifiedArtistImage` skipped a 429 or 5xx from Wikidata or Commons. Now an error reaches the route, which answers 503. A 404 from MusicBrainz, Wikidata or Commons still means missing, and a failed source does not matter when another source has an accepted image. After the review, a timeout, a network error, an unreadable answer and an error that MediaWiki sends with status 200 count as failed too, except Wikidata's `no-such-entity`, which means missing.

Tests seen failing first:

- `tests/artist-browser.app.test.ts`: timed out waiting for "Artist image could not be loaded." after a 503. It goes on to cover each kind of failure, Retry, the credit, the cache and the 404.
- `tests/artist-image-route.test.ts`: `404 !== 503` while MusicBrainz fails.
- `tests/artist-image.test.ts`: "Missing expected rejection" for a failing Commons and a failing Wikidata.

The error on RAYE's Artist page in the demo, with the image request answered 503 by the browser: [1280 wide](../screenshots/32-02/artist-image-failed-1280.png) and [390 wide](../screenshots/32-02/artist-image-failed-390.png).

Added after the review: the demo page links to this state on Stevie Wonder's Artist page, for which the mock Wikidata always answers 503: [the card at 1280 wide](../screenshots/32-02/demo-card-1280.png) and [390 wide](../screenshots/32-02/demo-card-390.png).
