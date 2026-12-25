# 03: Guard the main folder branch

**Type:** implementation

**What to build:** A Claude Code PreToolUse hook blocks `git checkout`, `git switch` and branch-creating commands that change the branch of the main repository folder, and tells the agent to use a worktree (see the conventions' worktree rule). Worktrees and file checkouts (`git checkout -- <path>`) are allowed.

**Blocked by:** None

**Status:** resolved

- [x] Switching branches in the main folder is blocked with a pointer to the worktree rule.
- [x] The same commands work in a worktree.

## Answer

- `scripts/branch-guard.mjs` is a PreToolUse hook on `Bash` (wired in `.claude/settings.json`). It blocks `git checkout` without `--` and any `git switch` when the target folder is a main folder (`git rev-parse --absolute-git-dir` equals `--git-common-dir`), and exits 2 with a pointer to the worktree rule. It follows `cd <dir>` and `git -C <dir>` through `&&`, `;`, `|` chains; quoted text such as `echo git checkout main` is not a command. Worktrees, `git checkout -- <path>`, and `git worktree add -b ...` are allowed. If the decision fails, the command is allowed.
- The decision logic (`checkCommand`) is tested against command strings in `tests/branch-guard.test.ts`, plus a real temporary repository with a worktree.
- Known gaps: `git branch -m/-f` and `git reset` are not guarded; commands built through variables are not parsed; subshells `(git checkout x)` and `env VAR=1 git checkout x` are not seen ([15](./15-guard-subshells-and-env-prefixes.md)).
- Review fixes: the hook also runs for `PowerShell` (`Set-Location`, `sl`, `Push-Location`, `pushd`, `git.exe`; `;` and `&&` already split). Git Bash drive paths (`/c/...`) in `cd` and `git -C` are read as `C:/...` on Windows. A checkout without `--` passes when it restores files: `.`, a commit followed by paths, `-p`, or one argument that is a path on disk and not a commit; `-b`, `-B`, `--orphan`, `--detach` and `--track` stay blocked, and the block reason says to put `--` before paths.
