# 07: Match worktree folders exactly in worktree:clean

**Type:** implementation

**What to build:** `npm run worktree:clean` stops only processes that belong to
the worktree. `mentionsFolder` in `scripts/worktree-clean.mjs` checks only the
character after the folder, so the command can stop an unrelated process. The
gap is older than epic 35 and was found in its review.

With the worktree `/repo/.claude/worktrees/25-03`, these match although they
belong to other folders:

- a process that uses `/mnt/backup/repo/.claude/worktrees/25-03/x` (reproduced
  with real `ps` output from WSL);
- a process whose working folder is named `25-03 (copy)`.

Suggested fix:

- In a command line, the match must start at the beginning of the text or after
  whitespace, a quote, `=` or a similar delimiter.
- Compare `cwd` exactly: equal to the folder, or starting with `folder/`, after
  stripping the ` (deleted)` that Linux appends.

**Blocked by:** None

**Status:** needs-triage
