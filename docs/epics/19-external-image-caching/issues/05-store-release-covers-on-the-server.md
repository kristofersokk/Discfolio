# 05: Store Release covers on the server

**Type:** follow-up

Found in the epic review (H2). Album covers and Artist portraits are stored on
the server, but exact Release covers are not: every request to
`/api/releases/[id]/artwork` downloads the cover from Cover Art Archive (up to
8 s) just to compute its `?v=` hash before the 307. The review fixes keep the
image a redirect was hashed from for one minute, so the hashed request that
follows no longer downloads it again. But after a reload, a cover the browser
already holds still waits for one full download before the redirect, so story
4 ("images I have seen appear at once after a reload") is not met for Release
covers. The spec's Out of Scope wrongly said server-side storage was already
in place for every image.

**Blocked by:** None.

**Status:** resolved

- [ ] Decide how to store exact Release covers (the cached artwork table, or a new one) and when to refresh them.
- [ ] The un-hashed route answers from storage without contacting Cover Art Archive.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [32/01](../../32-image-caching-follow-ups/issues/01-store-release-covers-on-the-server.md). Covers use the cached artwork table under `release:<id>`, which the Album metadata refresh already refreshes. Resolved at triage.
