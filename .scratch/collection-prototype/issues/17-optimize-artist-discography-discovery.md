# 17: Optimize large artist discography discovery

**Type:** improvement

**Status:** needs-triage

Artist browsing currently checks each album's releases separately before
excluding pseudo-release-only groups. MusicBrainz browse responses do not
include release status evidence, so the shared one-request-per-second limit
makes large discographies slow to complete.

Investigate safely batching or reusing catalog evidence while preserving
incremental results, collaborations, bootlegs, unknown status, retry, and
the rule against excluding groups based on incomplete release data.
