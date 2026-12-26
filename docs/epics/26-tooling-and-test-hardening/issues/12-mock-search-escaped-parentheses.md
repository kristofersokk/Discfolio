# 12: Parse escaped parentheses in the mock Album search

**Type:** implementation

**What to build:** The fix for [17/07](../../17-demo-cover-art-and-demo-page/issues/07-mock-search-escaped-parentheses.md). In `src/demo-mode/fixtures.ts`, allow `\\.` inside OR-groups and field values (`\(((?:\\.|[^()\\])*\sOR\s(?:\\.|[^()\\])*)\)`), and stop `parseFieldTerms` from ending a value at an escaped `)`.

**Blocked by:** None

**Status:** resolved

- [x] A unit test of `searchPreviewReleaseGroups` uses the exact strings `searchAlbums` builds, including user parentheses and the `artist` and `album` fields.

## Answer

In `src/demo-mode/fixtures.ts`, OR-groups and field values now allow `\\.`, so
an escaped `)` no longer ends a value. An escaped `(` also starts no group:
without that, 100,000 of them with no closing parenthesis took 17 s, and now
take under 30 ms. The field regex likewise starts a field name only at its
beginning, because a long run of letters took as long.

The unit test in `tests/demo-catalog-fixtures.test.ts` takes each query from
`searchAlbums` itself, through a mocked `fetch`. It was seen failing on its
first assertion: a search for `(Deluxe Edition)` returned no Album instead of
`Hello, I Must Be Going! (Deluxe Edition)`. The speed was measured by hand and
has no test.
