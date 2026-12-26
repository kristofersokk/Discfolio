# 02: Keep a worktree with an unmerged branch

**Type:** implementation

**What to build:** `npm run worktree:clean` keeps a worktree whose branch is not merged. Today it removes the worktree and keeps only the branch, so files that Git ignores are lost, as happened to 26/09 after a merge that had stopped on a conflict. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** resolved

- [x] With a branch that is not merged into `main` or another `integration/*` branch, the command changes and stops nothing, says why and exits with an error.
- [x] `--discard` removes such a worktree and still keeps its branch.
- [x] A rerun after a cleanup that stopped halfway still finishes.
- [x] [Worktrees](../../../conventions/coordinator.md#worktrees) describes it.

## Answer

`worktree:clean` checks the branch before it stops or deletes anything, by the same meaning of merged that it uses to delete the branch. When the worktree also has uncommitted files, the message names those too, so that `--discard` is not chosen without knowing of them. A worktree without a branch is kept when its commit is not merged.

The checks are skipped for what an earlier run had already begun to remove: a folder that Git no longer lists, and a listed one whose `.git` file is gone, as a run killed while Git deletes files can leave it. Before, such a rerun compared the main folder's files or failed. Without an earlier run, a listed worktree with no `.git` file is kept. A rerun that finds an unmerged branch and an intact `.git` file still needs `--discard` again.

Tests seen failing in `tests/worktree-clean.test.ts`: "keeps a worktree whose branch is not merged, …" and "keeps a worktree without a branch whose commits are not merged" were not rejected; "names the uncommitted files of an unmerged worktree too" named only the files; "a rerun finishes a removal that was killed while Git deleted the files" stopped on uncommitted files; and "a worktree without its .git file that no earlier run left is kept, …" gave no word of the missing file.
