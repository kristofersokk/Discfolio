# 17: Optimize large artist discography discovery

**Type:** improvement

**Status:** resolved

Artist browsing currently checks each album's releases separately before
excluding pseudo-release-only groups. MusicBrainz browse responses do not
include release status evidence, so the shared one-request-per-second limit
makes large discographies slow to complete.

Investigate safely batching or reusing catalog evidence while preserving
incremental results, collaborations, bootlegs, unknown status, retry, and
the rule against excluding groups based on incomplete release data.

## Answer

- Artist discographies now load 25 release groups per request instead of one.
- A paginated `release?artist=...&inc=release-groups` browse supplies
  positive-only eligibility hints. Hints cover multiple groups per request;
  release offsets advance by the number of records actually returned.
- Missing, pseudo-only, or otherwise unknown hints still use the complete
  per-group release browse. Only confirmed pseudo-only groups are excluded;
  positive hints preserve promotion and bootleg groups.
- Batch evidence is transient and bounded, and a new first-page visit starts
  fresh catalog validation. Existing incremental results and retry behavior
  remain covered by the browser integration test.
- The artist-browser test and full test suite pass; lint, formatting,
  type-check, and whitespace checks pass.
