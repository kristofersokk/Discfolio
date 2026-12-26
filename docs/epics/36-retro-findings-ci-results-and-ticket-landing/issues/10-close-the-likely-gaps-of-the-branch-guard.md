# 10: Close the likely gaps of the branch guard

**Type:** implementation

**What to build:** The fix for [34/07](../../34-retro-findings-one-check-and-agent-conventions/issues/07-tell-a-file-restore-from-a-bare-double-dash.md) and the agreed part of [34/08](../../34-retro-findings-one-check-and-agent-conventions/issues/08-close-the-older-gaps-of-the-branch-guard.md), both in `scripts/branch-guard.mjs`. The guard catches mistakes, not deliberate ways around it, so only forms an agent might plausibly type are closed. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] In the main folder, `git checkout main --` and `git checkout -b x --` are blocked. A `--` followed by a path, as in `git checkout main -- <path>`, is still allowed.
- [x] `git checkout -bfoo` is blocked.
- [x] The guard follows `cd -`, `popd` and `Pop-Location` back to the earlier folder: a switch after returning to the main folder is blocked, and one after returning to a worktree is allowed.
- [x] From a worktree, `git --git-dir=<main>/.git switch x` is blocked, also with the path as a separate word.
- [x] `git switch -h` is allowed.
- [x] Each form is tested. The other gaps listed in 34/08 stay open on purpose: `xargs`, a heredoc into `bash`, `function f { ...; }`, `iex`, `Start-Process`, typed assignments, `return git switch x`, and `GIT_DIR` set in a separate statement.

## Answer

`scripts/branch-guard.mjs` closes the listed forms, and the gaps left open on purpose are unchanged.

- Only a `--` with something after it is a file restore. What stands before a bare `--` is always read as a branch.
- Short options of `git checkout` are also read joined together, as in `-bfoo` and `-qb foo main`.
- The guard keeps the earlier folders and the `pushd` stack of each subshell. Repeating `cd -` goes to and fro in Bash and one step further back each time in PowerShell, as the real shells do. A bare `Push-Location` and a bare `pushd` are followed too.
- `--git-dir` is read in both spellings and wins over `GIT_DIR`.
- `-h` and `--help` are allowed for `git switch` and `git checkout`: git printed help and did not switch, also with a branch name beside them.

Seen failing first in `tests/branch-guard.test.ts`, each because `checkCommand` gave the old decision for the first form listed: "takes only a -- followed by a path for a file restore", "reads branch options joined with their value or with other options", "allows a branch command that only prints help", "follows a return to the earlier folder" and "follows --git-dir into the main folder". "allows the commands that landing a ticket needs in the main folder" passed from the start and guards against blocking too much.
