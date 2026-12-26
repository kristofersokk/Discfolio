# 01: Run the full check on every ticket

**Type:** implementation

**What to build:** Two check levels, quick and full, and a full check at the end of every ticket. The normal level (`check:normal`, `test:normal`) and the hook that denies a foreground full check are removed, and the rules say that a full check may run in the foreground with a 10-minute timeout. The full check warns when it takes longer than 5 minutes. Before the full-check guard goes, the branch guard takes over its reading of `env`, `NAME=value` and other prefixes, which is the work of [26/04](../../26-tooling-and-test-hardening/issues/04-guard-subshells-and-env-prefixes.md). See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] `npm run check:normal`, `npm run test:normal` and the normal level no longer exist, and no current doc, skill, script or test mentions them.
- [x] Check levels says when the full check runs: once per ticket after merging the integration branch, and before merging an epic into `main` unless that commit has already passed.
- [x] Always no longer requires the full check to run in the background, and `scripts/full-check-guard.mjs`, its settings entry, its tests and the hook-input fixtures only it uses are removed.
- [x] The full check warns when it takes longer than 5 minutes; tested through the check runner's exported functions.
- [x] `X=1 git switch foo`, `env X=1 git switch foo` and `command git switch foo` are blocked in the main folder and allowed in a worktree, and so is each other prefix the full-check guard read.
- [x] `apptest:check` keeps its rules, with messages that no longer name the normal level.

## Answer

The check levels are quick and full. `check:normal`, `test:normal`, the full-check guard, its settings entry, its tests and the two background fixtures are gone. The full check may run in the foreground, and `slowWarning` warns when a full run takes over 5 minutes, pointing at `test-timings.json`.

`scripts/shell-commands.mjs` now exports what the guard knew: `withoutPrefixes` (assignments, `env`, `command`, `exec`, `nice`, `nohup`, `stdbuf`, `time`, `timeout`) and `nestedCommand` (`bash -c`, `sh -c`, `eval`, `pwsh -Command`, `cmd /c`). The branch guard uses both, follows `env -C <folder>`, and recognizes `git` by its full path. In PowerShell it also reads past `env X=1`, which the old guard missed. Subshells, the other part of 26/04, were already covered; 26/04 was resolved at triage and nothing of it is left.

The guard's tests were also the only thorough tests of the shared command reader, so those cases moved to `tests/shell-commands.test.ts`.

The first full check failed on `releases-loading-browser.app.test.ts`, which this ticket had not touched: it read two positions in separate steps while content loading above moved the row. It now reads them in one step.

## Comments

- 2026-12-26, from the epic's review: the branch guard now also reads `env -S`, bundled options such as `env -iu X`, `builtin`, `GIT_DIR=<folder>`, `pwsh -WorkingDirectory` and cmd's `cd /d`. A `-c` after the name of a script is the script's own option and no longer blocks. What it still misses is in [07](./07-tell-a-file-restore-from-a-bare-double-dash.md) and [08](./08-close-the-older-gaps-of-the-branch-guard.md).
