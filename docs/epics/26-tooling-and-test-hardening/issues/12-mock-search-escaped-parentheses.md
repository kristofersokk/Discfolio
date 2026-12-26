# 12: Parse escaped parentheses in the mock Album search

**Type:** implementation

**What to build:** The fix for [17/07](../../17-demo-cover-art-and-demo-page/issues/07-mock-search-escaped-parentheses.md). In `src/demo-mode/fixtures.ts`, allow `\\.` inside OR-groups and field values (`\(((?:\\.|[^()\\])*\sOR\s(?:\\.|[^()\\])*)\)`), and stop `parseFieldTerms` from ending a value at an escaped `)`.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A unit test of `searchPreviewReleaseGroups` uses the exact strings `searchAlbums` builds, including user parentheses and the `artist` and `album` fields.
