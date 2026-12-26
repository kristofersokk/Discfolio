# 01: Commit epic claims to main and check for missed ones

**Type:** implementation

**What to build:** An epic's claim is on `main` before its integration branch exists, so that `main`'s epic map always shows the epics in progress. The workflow conventions say to commit `npm run status -- NN claimed` to `main` before making the integration branch, and `npm run status:check` fails, naming the epic, when a local `integration/NN-*` branch exists for an epic that `main`'s map does not show as `claimed` or `resolved`. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Workflow says to commit the epic's claim to `main` before making its integration branch.
- [x] `status:check` fails on an integration branch for an epic shown as `ready-for-agent`, naming the epic and the fix.
- [x] `status:check` passes for claimed and resolved epics with integration branches.
- [x] Tested through the status script's exported functions with a fixture epic tree and given branch names.

## Answer

[Workflow](../../../conventions/coordinator.md#starting-an-epic) says to claim an
epic on `main` before making its integration branch. `npm run status:check`
reads the epic map from `main` itself (`git show`), so it works from a
worktree on another branch. With `main` checked out it reads the working tree,
so the pre-commit hook accepts the commit that makes the claim. It fails for
every local `integration/NN-*` branch whose epic that map does not show as
`claimed` or `resolved`, giving the command that fixes it. Without Git, a repository, a `main` branch or a
map on it, the claim check reports nothing.

The rule is `findUnclaimedEpics(mainMap, branches)` in
`scripts/epic-status.mjs`; `scripts/status.mjs` reads Git. Tests in
`tests/epic-status.test.ts` cover both, the second with a temporary
repository and worktree. A real shallow CI checkout was not tried.
