# 06: Run the quick check on merge commits

**Type:** implementation

**What to build:** A merge without conflicts gets the quick check before Git commits it, as every other commit does. Git runs `pre-merge-commit`, not `pre-commit`, for such a merge, so two branches that each pass can put a failing commit on `main`. A `pre-merge-commit` hook in `.githooks/` does the same as `pre-commit`, with the logic in one place. This is the work of [30/07](../../30-retro-findings-claims-and-check-hook/issues/07-check-merge-commits-rebases-and-cherry-picks.md). See the [spec](../spec.md).

**Blocked by:** 02

**Status:** resolved

- [x] A merge without conflicts whose result fails a fast check is refused with the check's output, although both branches pass alone; tried with real Git in the main folder's setup and in a worktree.
- [x] After a refused merge, fixing the problem and running `git commit` finishes the merge.
- [x] A merge in a checkout without installed dependencies is refused with the message naming `npm ci`.
- [x] The hook tests cover `pre-merge-commit` as they do `pre-commit`, and the file is executable in Git.
- [x] The rule about what the commit hook covers, in [Check levels](../../../conventions/implementer.md#check-levels), says that merges run the quick check, that rebases, cherry-picks and fast-forwards do not, how to finish a refused merge, and not to skip the hook with `--no-verify`.

## Answer

`.githooks/pre-merge-commit` runs `pre-commit` from its own folder, so the logic stays in `pre-commit`. The missing-dependencies message now ends with "then git commit", which is right for a commit and for a refused merge.

`tests/git-hooks.test.ts` covers the merge hook: refused without dependencies, refused when only the merged result fails and then finished with `git commit`, and made when the check passes. It also checks that both hooks are executable in Git.

Tried with real Git and the real quick check, in a normal clone standing in for the main folder and in a throwaway worktree. One branch renamed an export and the other used the old name; each passed alone. The merge was refused with the type error, `git commit` finished it after the fix, and a merge before `npm ci` was refused with the message naming it.
