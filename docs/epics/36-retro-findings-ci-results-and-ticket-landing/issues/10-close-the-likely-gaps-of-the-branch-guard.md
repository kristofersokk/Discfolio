# 10: Close the likely gaps of the branch guard

**Type:** implementation

**What to build:** The fix for [34/07](../../34-retro-findings-one-check-and-agent-conventions/issues/07-tell-a-file-restore-from-a-bare-double-dash.md) and the agreed part of [34/08](../../34-retro-findings-one-check-and-agent-conventions/issues/08-close-the-older-gaps-of-the-branch-guard.md), both in `scripts/branch-guard.mjs`. The guard catches mistakes, not deliberate ways around it, so only forms an agent might plausibly type are closed. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] In the main folder, `git checkout main --` and `git checkout -b x --` are blocked. A `--` followed by a path, as in `git checkout main -- <path>`, is still allowed.
- [ ] `git checkout -bfoo` is blocked.
- [ ] The guard follows `cd -`, `popd` and `Pop-Location` back to the earlier folder: a switch after returning to the main folder is blocked, and one after returning to a worktree is allowed.
- [ ] From a worktree, `git --git-dir=<main>/.git switch x` is blocked, also with the path as a separate word.
- [ ] `git switch -h` is allowed.
- [ ] Each form is tested. The other gaps listed in 34/08 stay open on purpose: `xargs`, a heredoc into `bash`, `function f { ...; }`, `iex`, `Start-Process`, typed assignments, `return git switch x`, and `GIT_DIR` set in a separate statement.
