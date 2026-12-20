# 04: Make Release browsing scannable and accurate

**Type:** implementation

**What to build:** Let collectors find and compare an Album's Releases while seeing reliable, source-supported details for each exact issuing.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [ ] Show Releases directly in a bounded, vertically scrollable list with accessible Format controls outside the list and a height that adapts to small screens.
- [ ] Filter by Release title, country, or date and sort by date or title, newest-first by default; clearly indicate incomplete Release discovery.
- [ ] Show each Release's exact front cover only, with a placeholder for confirmed missing art and a recoverable failure state when retrieval fails; never substitute Album or other Release artwork.
- [ ] Show supported physical vinyl sizes separately from source-provided Album, EP, and Single classifications, preserving whether a classification applies to the Release or its Album group.
- [ ] Show LP counts only when the source identifies LP media; distinguish other known vinyl counts, omit insufficient or incomplete counts, and never count sides, CDs, or 7-inch records as LPs.
- [ ] Preserve Release assignments and collection operations, keep controls and cards keyboard-operable and responsive, and update directly conflicting Release guidance in project documentation.
- [ ] Add focused tests for filtering and sorting, incomplete lists, exact artwork states, medium/count edge cases, and size/classification distinctions.

## Answer

Resolved in commit `113085f` and merged to the integration branch in
`3cc8784`. Added Release filtering, sorting, exact artwork states, medium
counts, size/classification distinctions, and focused test coverage. The
Release scroller is capped at roughly 24rem at desktop and mobile widths.
