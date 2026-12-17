# 01: Unify Album and Artist search

**Type:** implementation

**What to build:** Let collectors search Artists and Albums from one query and browse either kind of result without losing useful results when one search fails.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Replace the separate search modes with one query that searches both Artists and Albums, showing Artist results before Album results and clearly distinguishing each result type.
- [x] Keep pagination, loading, retry, and partial-failure behavior independent for Artists and Albums; either result set remains usable if the other request fails.
- [x] Support both submission and the existing debounced search behavior while preserving query validation, source semantics, and MusicBrainz rate limits.
- [x] Preserve keyboard and screen-reader operation, responsive layouts, and update directly conflicting search guidance in project documentation.
- [x] Add focused tests for mixed results, independent pagination and failures, retry, and both supported search triggers.

## Answer

Implemented in commit `273f0d7`: the search page now searches Artists and Albums
from one query, keeps both result sets independently paginated and retryable,
and preserves debounced and explicit submission. Updated documentation and
browser coverage verify mixed results, partial failures, pagination, retries,
and URL validation.
