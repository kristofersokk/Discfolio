# 14: Do not let abandoned searches hold up a new one

**Type:** follow-up

Found while diagnosing [13](./13-find-why-the-unified-search-test-fails-at-times.md). When a search is replaced, the page cancels its requests, but the server still sends them to MusicBrainz in turn, one a second. In that test the Artists of the last search come after 4.3 seconds, because two Album searches that nobody waits for any more go first. Each replaced search can add up to two seconds.

**Blocked by:** None

**Status:** needs-triage

- [ ] Decide whether a cancelled search leaves the MusicBrainz queue when its turn has not come (`request` in `src/catalog/musicbrainz.ts`, with the signal of the route's request), and whether its results are still worth saving.
