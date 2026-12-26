# 06: Retry an Artist portrait that failed to load

**Type:** follow-up

Found in the epic review (L1). When `/api/artists/[id]/image` answers 503 (the
portrait service could not be reached), `ArtistImage` treats it like a 404 and
shows the "Artist image missing" placeholder with no way to retry until a
reload. Release covers show "Artwork could not be loaded." with a Retry button
in this case. It already behaved this way before the epic.

**Blocked by:** None.

**Status:** resolved

- [ ] A 503 shows an error with a Retry button instead of the missing-image placeholder.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [32/02](../../32-image-caching-follow-ups/issues/02-retry-an-artist-image-that-failed-to-load.md). Resolved at triage.
