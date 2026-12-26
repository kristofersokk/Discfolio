# 01: Match worktree folders exactly in worktree:clean

**Type:** implementation

**What to build:** The fix for [35/07](../../35-retro-findings-test-first-ci-and-conventions/issues/07-match-worktree-folders-exactly.md). `mentionsFolder` in `scripts/worktree-clean.mjs` finds the folder anywhere in a text and checks only the character after it, so `worktree:clean` can stop an unrelated process. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] In a command line, the folder matches only at the start or after whitespace, a quote, `=` or a similar delimiter: `/mnt/backup/repo/.claude/worktrees/25-03/x` does not match `/repo/.claude/worktrees/25-03`.
- [x] A working folder matches only when it is the folder or inside it, after Linux's ` (deleted)` suffix is removed: `25-03 (copy)` does not match `25-03`.
- [x] Both cases are tested, and the existing matches still work, Git Bash drive paths included.

## Answer

In a command line, the folder now counts only at the start of a path: at the beginning of the text, after whitespace, a quote, a backtick, `=`, `,`, `;`, `|`, `&`, `<`, `>` or an opening or closing bracket, or after `file://` or `\\?\`. A colon does not count, because `host:/repo` names a folder of another machine; a folder that follows a colon in a list such as `NODE_PATH=/a:/repo` is therefore not found. Git Bash drive paths are recognized after the same delimiters. A working folder is compared as a whole path, after Linux's ` (deleted)` is removed.

Tests seen failing in `tests/worktree-clean.test.ts`: "matchProcesses ignores a folder whose path only ends like the worktree" matched `/mnt/backup/repo/.claude/worktrees/25-03/x`, and "matchProcesses compares a working folder as a whole path" matched `25-03 (copy)`.
