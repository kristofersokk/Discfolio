# 01: Commit epic claims to main and check for missed ones

**Type:** implementation

**What to build:** An epic's claim is on `main` before its integration branch exists, so that `main`'s epic map always shows the epics in progress. The workflow conventions say to commit `npm run status -- NN claimed` to `main` before making the integration branch, and `npm run status:check` fails, naming the epic, when a local `integration/NN-*` branch exists for an epic that `main`'s map does not show as `claimed` or `resolved`. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Workflow says to commit the epic's claim to `main` before making its integration branch.
- [ ] `status:check` fails on an integration branch for an epic shown as `ready-for-agent`, naming the epic and the fix.
- [ ] `status:check` passes for claimed and resolved epics with integration branches.
- [ ] Tested through the status script's exported functions with a fixture epic tree and given branch names.
