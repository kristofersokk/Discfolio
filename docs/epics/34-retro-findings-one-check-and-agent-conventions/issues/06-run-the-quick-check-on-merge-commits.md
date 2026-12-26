# 06: Run the quick check on merge commits

**Type:** implementation

**What to build:** A merge without conflicts gets the quick check before Git commits it, as every other commit does. Git runs `pre-merge-commit`, not `pre-commit`, for such a merge, so two branches that each pass can put a failing commit on `main`. A `pre-merge-commit` hook in `.githooks/` does the same as `pre-commit`, with the logic in one place. This is the work of [30/07](../../30-retro-findings-claims-and-check-hook/issues/07-check-merge-commits-rebases-and-cherry-picks.md). See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A merge without conflicts whose result fails a fast check is refused with the check's output, although both branches pass alone; tried with real Git in the main folder's setup and in a worktree.
- [ ] After a refused merge, fixing the problem and running `git commit` finishes the merge.
- [ ] A merge in a checkout without installed dependencies is refused with the message naming `npm ci`.
- [ ] The hook tests cover `pre-merge-commit` as they do `pre-commit`, and the file is executable in Git.
- [ ] The rule about what the commit hook covers, in [Check levels](../../../conventions/implementer.md#check-levels), says that merges run the quick check, that rebases, cherry-picks and fast-forwards do not, how to finish a refused merge, and not to skip the hook with `--no-verify`.
