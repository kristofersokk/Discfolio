# 07: Keep a worktree that has no commits yet

**Type:** implementation

**What to build:** The fix for [36/12](../../36-retro-findings-ci-results-and-ticket-landing/issues/12-keep-a-ticket-worktree-without-commits.md). `npm run ticket:land` and `npm run worktree:clean` refuse a branch that never had a commit of its own, before anything is stopped or removed. `worktree:clean --discard` removes such a worktree on purpose. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Git's log of the branch tells a branch without commits from one that has landed: with only its creation in it, the branch never had a commit. If that does not hold, such as after a rebase or a fast-forward, the Answer says what is used instead.
- [x] The refusal names the worktree and branch and says how to discard it.
- [x] Rerunning either command after a cleanup that failed halfway still finishes it.
- [x] A branch whose commits have landed is cleaned as now.
- [x] Tests cover each case with a real Git repository, and the first fails first.

## Answer

A branch's log with only its creation in it does not hold as the test: a branch without commits also gets log entries when it follows its integration branch by fast-forward, rebase or reset. Used instead (`hasOwnCommits` in `scripts/worktree-clean.mjs`):

- The branch has commits of its own when an entry of its log made one: a commit, cherry-pick, revert, `am` or a merge that was not a fast-forward. The entries of a rebase stay behind the commits they moved, so a rebased branch still counts.
- Only entries since the name was last created or reset (`git checkout -B`) count. Deleting a branch deletes its log.
- An `integration/*` branch gets its commits by fast-forward from ticket branches, so there a fast-forward from anything but `main` counts.
- A log that has expired shows nothing, and the worktree is then kept; `--discard` removes it.

`ticket:land` refuses a branch without commits of its own before anything changes. When the integration branch lacks some of the branch's commits, because it was created from a branch that had them or its log has expired, the message gives the commands that land it by hand (added by the epic's review: it used to fast-forward first, and the cleanup then refused). `worktree:clean` skips the check when an earlier run left its note, so a rerun finishes; a note older than the worktree's `.git` file is of an earlier worktree of the same name and no longer counts.

Not covered: `git checkout -B` of an old branch name to the commit it already points at writes no log entry, so the old branch's commits still count. A worktree without a branch is cleaned as before.

Seen failing first, in `tests/worktree-clean.test.ts` and `tests/ticket-land.test.ts`: "keeps a worktree whose branch never had a commit", "a branch that only followed another branch still has no commits", "a branch name used before, or a log that has expired", "cleans a merged integration branch that only got its commits by fast-forward" and "a rerun finishes a discarded worktree without commits, but not a new one with its name and branch" (Missing expected rejection: the worktree was removed; the first one on the missing "no commit" message), and "refuses a worktree whose branch has no commits yet" (it named the uncommitted file instead). Both files also pass on Linux.
