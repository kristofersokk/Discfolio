# 07: Keep a worktree that has no commits yet

**Type:** implementation

**What to build:** The fix for [36/12](../../36-retro-findings-ci-results-and-ticket-landing/issues/12-keep-a-ticket-worktree-without-commits.md). `npm run ticket:land` and `npm run worktree:clean` refuse a branch that never had a commit of its own, before anything is stopped or removed. `worktree:clean --discard` removes such a worktree on purpose. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Git's log of the branch tells a branch without commits from one that has landed: with only its creation in it, the branch never had a commit. If that does not hold, such as after a rebase or a fast-forward, the Answer says what is used instead.
- [ ] The refusal names the worktree and branch and says how to discard it.
- [ ] Rerunning either command after a cleanup that failed halfway still finishes it.
- [ ] A branch whose commits have landed is cleaned as now.
- [ ] Tests cover each case with a real Git repository, and the first fails first.
