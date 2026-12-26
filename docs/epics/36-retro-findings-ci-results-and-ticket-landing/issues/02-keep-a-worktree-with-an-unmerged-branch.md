# 02: Keep a worktree with an unmerged branch

**Type:** implementation

**What to build:** `npm run worktree:clean` keeps a worktree whose branch is not merged. Today it removes the worktree and keeps only the branch, so files that Git ignores are lost, as happened to 26/09 after a merge that had stopped on a conflict. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] With a branch that is not merged into `main` or another `integration/*` branch, the command changes and stops nothing, says why and exits with an error.
- [ ] `--discard` removes such a worktree and still keeps its branch.
- [ ] A rerun after a cleanup that stopped halfway still finishes.
- [ ] [Worktrees](../../../conventions/coordinator.md#worktrees) describes it.
