# 01: Unify Album and Artist search

**Type:** implementation

**What to build:** Let collectors search Artists and Albums from one query and browse either kind of result without losing useful results when one search fails.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Replace the separate search modes with one query that searches both Artists and Albums, showing Artist results before Album results and clearly distinguishing each result type.
- [ ] Keep pagination, loading, retry, and partial-failure behavior independent for Artists and Albums; either result set remains usable if the other request fails.
- [ ] Support both submission and the existing debounced search behavior while preserving query validation, source semantics, and MusicBrainz rate limits.
- [ ] Preserve keyboard and screen-reader operation, responsive layouts, and update directly conflicting search guidance in project documentation.
- [ ] Add focused tests for mixed results, independent pagination and failures, retry, and both supported search triggers.
