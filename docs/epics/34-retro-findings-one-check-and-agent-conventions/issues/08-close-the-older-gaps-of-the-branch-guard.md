# 08: Close the older gaps of the branch guard

**Type:** implementation

**What to build:** Decide which of these gaps of the branch guard
(`scripts/branch-guard.mjs`) are worth closing. They are older than epic 34 and
were found in its review, by calling `checkCommand`.

Allowed, although they switch the main folder's branch. In Bash:

- `git checkout -bfoo`
- `cd <worktree> && cd - && git switch x`
- `pushd <worktree>; popd; git switch x`
- `function f { git switch x; }; f` (the form `f() { ...; }` is blocked)
- `xargs git checkout main`
- a heredoc into `bash`
- from a worktree, `git --git-dir=<main>/.git switch x` and
  `export GIT_DIR=<main>/.git; git switch x`

In PowerShell:

- `Push-Location <worktree>; Pop-Location; git switch x`
- `iex "git switch x"`
- `[string]$x = git switch y`
- `return git switch x`
- `Start-Process git "switch x"`
- from a worktree, `$env:GIT_DIR = '<main>/.git'; git switch x`

Blocked, although it only prints help: `git switch -h`.

**Blocked by:** None

**Status:** needs-triage
