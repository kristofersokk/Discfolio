# 01: Run the full check on every ticket

**Type:** implementation

**What to build:** Two check levels, quick and full, and a full check at the end of every ticket. The normal level (`check:normal`, `test:normal`) and the hook that denies a foreground full check are removed, and the rules say that a full check may run in the foreground with a 10-minute timeout. The full check warns when it takes longer than 5 minutes. Before the full-check guard goes, the branch guard takes over its reading of `env`, `NAME=value` and other prefixes, which is the work of [26/04](../../26-tooling-and-test-hardening/issues/04-guard-subshells-and-env-prefixes.md). See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `npm run check:normal`, `npm run test:normal` and the normal level no longer exist, and no current doc, skill, script or test mentions them.
- [ ] Check levels says when the full check runs: once per ticket after merging the integration branch, and before merging an epic into `main` unless that commit has already passed.
- [ ] Always no longer requires the full check to run in the background, and `scripts/full-check-guard.mjs`, its settings entry, its tests and the hook-input fixtures only it uses are removed.
- [ ] The full check warns when it takes longer than 5 minutes; tested through the check runner's exported functions.
- [ ] `X=1 git switch foo`, `env X=1 git switch foo` and `command git switch foo` are blocked in the main folder and allowed in a worktree, and so is each other prefix the full-check guard read.
- [ ] `apptest:check` keeps its rules, with messages that no longer name the normal level.
