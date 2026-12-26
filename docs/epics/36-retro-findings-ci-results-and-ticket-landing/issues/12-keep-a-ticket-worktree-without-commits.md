# 12: Keep a ticket worktree that has no commits yet

**Type:** implementation

**What to build:** `npm run ticket:land` on a ticket branch with no commits of its own reports success and removes the worktree, so a mistyped name stops the agent working there. Such a branch is an ancestor of the integration branch, so `ticket:land` takes it for landed, and `npm run worktree:clean` takes it for merged and does the same. A rerun of either command after a failed cleanup must keep working. Found in the review of epic 36. See the [spec](../spec.md).

**Blocked by:** None

**Status:** needs-triage
