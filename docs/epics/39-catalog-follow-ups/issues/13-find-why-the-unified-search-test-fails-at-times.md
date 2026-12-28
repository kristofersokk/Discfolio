# 13: Find why the unified search test fails at times

**Type:** implementation

**What to build:** Find and fix the cause of a rare failure of "unified search finds Artists and preserves browser search behavior" in `tests/artist-browser.app.test.ts`. On 2026-12-28 it failed once in `npm run test:linux -- --changed` on 457c5d1 and passed in the next run of the same commit.

**Blocked by:** None

**Status:** resolved

At line 727, after the unanswered "stale" search is replaced by a second "radio" search, the link to Thom Yorke did not appear within 15 seconds. The same test found it earlier, so the second search should be answered from the search cache. Either the test or the Search page may be at fault: a page that sometimes misses a search after an unanswered one would be a real flaw. The test has failed before, at other steps: a timeout that passed on the next run ([07/04](../../07-path-alias-imports/issues/04-triage-flaky-exact-release-browser-test.md)) and an overflow in CI ([26/15](../../26-tooling-and-test-hardening/issues/15-fix-the-tests-that-fail-in-ci.md)).

## Answer

Neither the Search page nor the test's steps are at fault: the disk of WSL was. The page sends the "radio" search at once. Pressing Enter asks for fresh results, so the search is not answered from the search cache, as this ticket assumed. It waits for its turn behind the two abandoned Album searches and its own Album search, which takes 4.3 seconds. Each answer is saved in SQLite in between. A commit waits until the disk has the data, and the server answers nothing meanwhile. `npm run test:linux` installs and builds just before the tests, so the disk is still busy writing that for a while.

- Six copies of the test up to this step, run at once over and over on Linux, took 4.3 seconds, except when the disk stalled: then all six servers stood still at the same moment, and the step took 6.8 to 13.4 seconds.
- A loop of only this step, with 100 MB files written beside it, took 15.3, 15.8 and 17.9 seconds in the three servers with their data on the disk, over the test's limit of 15. They were waiting in the kernel for the file system's journal (`jbd2_log_wait_commit`). The three with their data in memory never stood still for longer than 0.6 seconds.
- The log of the failed run no longer exists, so that it stalled the same way is a conclusion, not something seen. It fits: the steps before took their usual 14 seconds.

`scripts/linux-tests.sh` now keeps the tests' temporary files in `/dev/shm`, in memory. The same loop, with the disk stalled for 5.5 seconds, then took at most 4.8 seconds in 120 rounds, and every test file passes on Linux. Runs on Windows and in CI are unchanged and could still meet such a stall. The script has no automated test.

That abandoned searches hold up the next one is [14](./14-do-not-let-abandoned-searches-hold-up-a-new-one.md).
