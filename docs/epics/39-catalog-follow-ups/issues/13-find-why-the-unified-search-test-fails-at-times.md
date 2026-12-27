# 13: Find why the unified search test fails at times

**Type:** implementation

**What to build:** Find and fix the cause of a rare failure of "unified search finds Artists and preserves browser search behavior" in `tests/artist-browser.app.test.ts`. On 2026-12-28 it failed once in `npm run test:linux -- --changed` on 457c5d1 and passed in the next run of the same commit.

**Blocked by:** None

**Status:** needs-triage

At line 727, after the unanswered "stale" search is replaced by a second "radio" search, the link to Thom Yorke did not appear within 15 seconds. The same test found it earlier, so the second search should be answered from the search cache. Either the test or the Search page may be at fault: a page that sometimes misses a search after an unanswered one would be a real flaw. The test has failed before, at other steps: a timeout that passed on the next run ([07/04](../../07-path-alias-imports/issues/04-triage-flaky-exact-release-browser-test.md)) and an overflow in CI ([26/15](../../26-tooling-and-test-hardening/issues/15-fix-the-tests-that-fail-in-ci.md)).
