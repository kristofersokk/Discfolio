# 10: Do not ask for a retry when a stored cover is gone

**Type:** follow-up

Found while building [03](./03-treat-an-incomplete-discovery-as-fresh-for-a-day.md), and there before it. When the Cover Art Archive answers 404 for a cover that Discfolio has stored, `refreshArtwork` (`src/library/artwork.ts`) counts it as failed. The stored cover is kept, which is right, but Refresh album metadata then says that it is incomplete and asks for a retry, each time, although a retry gets the same answer. Found by reading the code, not by running it.

**Blocked by:** None

**Status:** needs-triage

- [ ] Decide what a refresh says when a stored cover is no longer at its source: nothing, or that the stored one was kept, without asking for a retry.
