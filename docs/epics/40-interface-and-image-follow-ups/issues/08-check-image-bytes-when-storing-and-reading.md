# 08: Check image bytes when storing and reading

**Type:** implementation

**What to build:** The fix for [32/03](../../32-image-caching-follow-ups/issues/03-check-image-bytes-before-storing.md). An Artist image or cover is stored only when its first bytes are those of a JPEG, PNG, WebP or GIF. A stored image that fails the check counts as not stored, so it is downloaded again. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A download whose bytes fail the check counts as a failed load, not as a missing image, and nothing is stored.
- [x] Bytes of another accepted type than the content type says are stored with the type that the bytes show.
- [x] A stored image with broken bytes is replaced by a good download. Without one, the load fails as any other.
- [x] Artist images, Album covers and Release covers share one check. A refresh never replaces a good cover with broken bytes.
- [x] Each case has a test, and the first two fail first.

## Answer

`imageTypeOf` in `src/lib/image-type.ts` tells the type from the first bytes of an image as stored. Artist images, Album covers and Release covers use it both when a download arrives and when a stored image is read.

- The bytes alone decide, not the content type that the service sent. A good image sent as, for example, `application/octet-stream` is therefore accepted too. A web page or an empty file in place of an Artist image is now a failed load; it was a missing image before.
- A stored image with the wrong type is answered with the type of its bytes, without a new download.
- An Album cover requested with a `?v=` hash is now loaded when none is stored, as a Release cover already was. Otherwise a broken stored cover would have been answered as missing.
- A refresh keeps the good cover and reports the failure.

Tests seen failing first, in `tests/release-artwork.test.ts`, `tests/artist-image.test.ts` and `tests/concurrent-writes.test.ts`: broken covers were stored and answered with a redirect instead of a 503, a JPEG sent as a PNG kept the type PNG, broken stored images were not replaced, broken Artist images were not rejected, and a refresh with broken bytes reported no failure. `tests/image-type.test.ts` failed because the module did not exist.
