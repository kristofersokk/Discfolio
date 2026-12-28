# 02: Keep quiet when a stored cover is gone

**Type:** implementation

**What to build:** The fix for [39/10](../../39-catalog-follow-ups/issues/10-do-not-ask-for-a-retry-when-a-stored-cover-is-gone.md). When the Cover Art Archive answers 404 for a cover that Discfolio has stored, "Refresh album metadata" keeps the stored cover and counts it as no failure. `refreshArtwork` (`src/library/artwork.ts`) now sets `failed` for it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A refresh with such a 404 keeps the stored cover, says that it succeeded and asks for no retry.
- [ ] Any other failed answer, a timeout or an unreadable image still makes the refresh incomplete, with or without a stored cover.
- [ ] A 404 without a stored cover is no failure, as before.
