# 03: Review scripts that can do damage

**Type:** implementation

**What to build:** The reviewer looks for damage in every script that stops processes or deletes files. Epic 31's review found that `worktree:clean` could stop an unrelated process, but only because the coordinator's prompt pointed there. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] [Checks only a review makes](../../../conventions/reviewer.md#checks-only-a-review-makes) says that a new or changed script that stops processes or deletes files is tried on scratch fixtures against a reused process id, a file or folder that is not its own, and a rerun after it stopped halfway.

## Answer

Checks only a review makes has the reviewer try each new or changed script that
stops processes or deletes files against the three damaging cases.
