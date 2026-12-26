# 07: Mock Album search misparses escaped parentheses

**Type:** follow-up

Found in the epic review (finding 8). In `src/demo-mode/fixtures.ts` the
OR-group regex `\(([^()]*\sOR\s[^()]*)\)` cannot match a group whose term holds
`\(` or `\)`, which `terms()` in `src/catalog/musicbrainz.ts` produces for
user parentheses (for example `(artist:\(foo\)* OR releasegroup:\(foo\)*)`).
The mock then falls back to the old "every term matches both fields" rule.
`parseFieldTerms` also stops values at an escaped `)`. Ordinary words parse
correctly; only the browser test covers this today.

**Blocked by:** None.

**Status:** resolved

- [ ] Allow `\\.` inside groups and values
      (`\(((?:\\.|[^()\\])*\sOR\s(?:\\.|[^()\\])*)\)`).
- [ ] Add a unit test of `searchPreviewReleaseGroups` with the exact strings
      `searchAlbums` builds, including the `artist` and `album` fields.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/12](../../26-tooling-and-test-hardening/issues/12-mock-search-escaped-parentheses.md). Resolved at triage.
