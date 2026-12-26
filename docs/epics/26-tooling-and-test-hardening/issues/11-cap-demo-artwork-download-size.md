# 11: Cap demo artwork download size

**Type:** implementation

**What to build:** The fix for [17/06](../../17-demo-cover-art-and-demo-page/issues/06-cap-demo-artwork-download-size.md). `getImage` in `scripts/demo-artwork.mjs` reads the whole body, so a cover over the app's 5 MiB cap (`MAX_IMAGE_BYTES`) is saved and served, then rejected by the app and never retried. Check `content-length` and stream the body with the same 5 MiB cap, counting anything larger as failed.

**Blocked by:** 10

**Status:** resolved

- [x] A cover over 5 MiB, by `content-length` or while streaming, counts as failed and is not saved.

## Answer

`getImage` refuses a cover whose `content-length` is over 5 MiB without reading it, and otherwise reads the body in pieces and cancels the download once it passes the cap, so a missing or wrong length does not get around it. A cover of exactly 5 MiB is saved, as in the app. A cover that is too large is tried again on every start, like any other failure. The cap is a constant in the script, as it is in both app modules that have it. A cover over the cap that an earlier version saved stays until its file is deleted.

Seen failing first in `tests/demo-artwork.test.ts`: "a cover over 5 MiB counts as failed…" (it counted as downloaded). The exact 5 MiB test guards the limit and passed before the change too.
