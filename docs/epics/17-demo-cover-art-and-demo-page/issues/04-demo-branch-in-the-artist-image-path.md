# 04: Demo-only branch in the real app's Artist image path

**Type:** follow-up

Found in the epic review (finding 5). `getArtistImage` in
`src/library/artist-image.ts` branches on `DISCFOLIO_DEMO_MODE` and asks the
demo's mock artwork service for the Artist image instead of running
`loadVerifiedArtistImage`. Nothing in the real app sets the variable, so
nothing leaks today, but demo code lives in a production module while the rest
of the demo points real code at mock services (`DISCFOLIO_ARTWORK_URL`, the
mock catalog). Since the review fixes, the demo image itself comes from
`loadVerifiedArtistImage`, so only the branch remains.

**Blocked by:** None.

**Status:** resolved

- [ ] Decide whether to serve mock MusicBrainz relationships, Wikidata and
      Commons endpoints (and make the Commons and Wikidata base URLs
      configurable) so the real loader runs unchanged in demo mode, and drop
      the branch.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [27/01](../../27-artist-image-sources/issues/01-run-the-real-artist-image-loader-in-demo-mode.md). Resolved at triage.
