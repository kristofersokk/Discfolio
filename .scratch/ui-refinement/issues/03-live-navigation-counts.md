# 03: Show live Library and Wishlist counts

**What to build:** Let collectors see accurate, independently maintained Library and Wishlist Album counts in navigation, even while browsing saved data without a catalog connection.

**Blocked by:** 02: Refine the application shell.

**Status:** resolved

- [x] Display accessible counts next to Library and Wishlist labels in desktop and mobile navigation, counting distinct Album IDs represented by each list rather than Editions. Count an Album appearing in both lists independently.
- [x] Show zero only after a successful empty response; distinguish loading and unavailable counts from zero, and handle failed reads and revalidation explicitly without polling or requiring catalog availability.
- [x] Synchronize counts after successful additions, edits, and removals, including Album detail and named Edition workflows. A failed mutation must not be presented as a successful count change.
- [x] Exercise empty and populated lists, multiple Editions of one Album, an Album in both lists, successful additions and removals, failed mutations, and loading or failed count responses using controlled browser fixtures.

## Answer

Added accessible Library and Wishlist counts based on distinct Album IDs, with explicit loading and unavailable states. Counts revalidate on route changes, retries, and successful collection mutations from Album detail and named Edition workflows. Browser coverage verifies empty and populated collections, multiple Editions, independent list membership, mutation failures, and retry behavior.

Checks passed: `npm test`, `npm run lint`, `npm run format:check`, `npm run typecheck`, and `npm run build`.
