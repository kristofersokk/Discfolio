# 08: Check image bytes when storing and reading

**Type:** implementation

**What to build:** The fix for [32/03](../../32-image-caching-follow-ups/issues/03-check-image-bytes-before-storing.md). An Artist image or cover is stored only when its first bytes are those of a JPEG, PNG, WebP or GIF. A stored image that fails the check counts as not stored, so it is downloaded again. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A download whose bytes fail the check counts as a failed load, not as a missing image, and nothing is stored.
- [ ] Bytes of another accepted type than the content type says are stored with the type that the bytes show.
- [ ] A stored image with broken bytes is replaced by a good download. Without one, the load fails as any other.
- [ ] Artist images, Album covers and Release covers share one check. A refresh never replaces a good cover with broken bytes.
- [ ] Each case has a test, and the first two fail first.
