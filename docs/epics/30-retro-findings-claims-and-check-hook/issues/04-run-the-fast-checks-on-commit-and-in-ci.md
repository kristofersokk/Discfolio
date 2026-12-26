# 04: Run the fast checks on commit and in CI

**Type:** implementation

**What to build:** No commit lands without the quick check. A committed Git pre-commit hook runs `npm run check:quick`, set up by `npm ci` through `core.hooksPath` without a new dependency, and works in the main folder, in worktrees and from both agent shells. When dependencies are not installed, it fails and says to run `npm ci`. CI also runs `status:check`, `windowshide:check` and `apptest:check`, which it skips today. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A commit that breaks a fast check, such as a misnamed app test, is refused with the check's output; tried in the main folder and in a worktree.
- [ ] A commit in a checkout without `node_modules` is refused with a message naming `npm ci`.
- [ ] `npm ci` sets the hook up, and still succeeds where there is no Git repository.
- [ ] `.github/workflows/ci.yml` runs all the fast checks; a test fails when a check in `fastChecks` is missing from it.
- [ ] Workflow's Check levels section says that commits run the quick level.
