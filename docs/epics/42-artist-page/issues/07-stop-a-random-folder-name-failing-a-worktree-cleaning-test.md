# 07: Stop a random folder name failing a worktree cleaning test

**Type:** bug

**Status:** needs-triage

**Found in:** [01](./01-choose-the-artist-page-layout.md), during its full check.

`tests/worktree-clean.test.ts`, "removes the worktree, falls back to deleting the folder when git fails, …", asserts that `git worktree list` does not match `/t1/`. The list also holds the main folder, a temporary folder with a random name, such as `wt-clean-k3t1KJ`, so the test fails when that name happens to contain `t1`.
