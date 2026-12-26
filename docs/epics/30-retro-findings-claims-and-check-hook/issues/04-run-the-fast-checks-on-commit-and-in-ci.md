# 04: Run the fast checks on commit and in CI

**Type:** implementation

**What to build:** No commit lands without the quick check. A committed Git pre-commit hook runs `npm run check:quick`, set up by `npm ci` through `core.hooksPath` without a new dependency, and works in the main folder, in worktrees and from both agent shells. When dependencies are not installed, it fails and says to run `npm ci`. CI also runs `status:check`, `windowshide:check` and `apptest:check`, which it skips today. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [ ] A commit that breaks a fast check, such as a misnamed app test, is refused with the check's output; tried in the main folder and in a worktree.
- [x] A commit in a checkout without `node_modules` is refused with a message naming `npm ci`.
- [x] `npm ci` sets the hook up, and still succeeds where there is no Git repository.
- [x] `.github/workflows/ci.yml` runs all the fast checks; a test fails when a check in `fastChecks` is missing from it.
- [x] Workflow's Check levels section says that commits run the quick level.

## Answer

`.githooks/pre-commit` runs `npm run check:quick`. It clears Git's hook
variables first and refuses a checkout without
`node_modules/.package-lock.json`, so a worktree does not borrow the main
folder's dependencies. The package's `prepare` script runs
`scripts/set-up-git-hooks.mjs`, which sets the relative `core.hooksPath` when
the package folder is a repository root; it leaves a different value alone with
a message, and does nothing where the script, Git or a repository is missing.
CI now runs `status:check`, `windowshide:check` and `apptest:check`, and
`tests/ci-workflow.test.ts` compares it with `fastChecks`.

The hook was tried with real commits in a throwaway clone and in a worktree of
that clone, from Git Bash and PowerShell, because the main folder stays on
`main` and does not have the hook yet. The first criterion stays open for its
main-folder part: the coordinating agent tries the hook there when the epic is
merged, and ticks it then.
`npm ci` was also run with only the two package files, as the Dockerfile's
dependency stage has them. The CI workflow has not run on GitHub yet.
