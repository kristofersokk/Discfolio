# 11: Cap demo artwork download size

**Type:** implementation

**What to build:** The fix for [17/06](../../17-demo-cover-art-and-demo-page/issues/06-cap-demo-artwork-download-size.md). `getImage` in `scripts/demo-artwork.mjs` reads the whole body, so a cover over the app's 5 MiB cap (`MAX_IMAGE_BYTES`) is saved and served, then rejected by the app and never retried. Check `content-length` and stream the body with the same 5 MiB cap, counting anything larger as failed.

**Blocked by:** 10

**Status:** ready-for-agent

- [ ] A cover over 5 MiB, by `content-length` or while streaming, counts as failed and is not saved.
