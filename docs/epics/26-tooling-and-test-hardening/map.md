# 26: Tooling and test hardening — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02, 05 and 06 change `scripts/shot.mjs` and run in that order; 11 waits for 10 because both change `scripts/demo-artwork.mjs`; 09 records the hooks 08 adds. The rest can run in any order.
- 04 moved to 34/01 and 07 to 31/06 on 2026-12-26, from the retro of epics 29 and 30.
- [08](./issues/08-per-session-alert-mode.md#answer): `alert-mode-on` lists session ids, a PreToolUse hook changes it, and the alerts command reports whether that worked.
- [02](./issues/02-fail-fast-when-the-demo-exits-before-ready.md#answer): `shot` watches the demo's process and prints the end of `.scratch/demo.log` when it exits early.
- [05](./issues/05-keep-the-dev-indicator-hidden-after-a-click-navigates.md#answer): an init script hides the dev indicator on every page the shot browser loads.
- [06](./issues/06-validate-recipe-values-like-flags.md#answer): a recipe's `widths`, `height` and `timeout` go through the same checks as the flags.
- 15 was added on 2026-12-26, with the user's approval, after the CI run of epic 35 failed.
- [09](./issues/09-record-hook-input-interactively.md#answer): every hook fixture is recorded input, `scripts/record-hook-input.mjs` records them again, and `/clear` gives the chat a new `session_id`.
- [15](./issues/15-fix-the-tests-that-fail-in-ci.md): both CI failures were in the tests; the Artist results check waits until the replaced Album card has animated out.
- [10](./issues/10-demo-artwork-temp-files-and-missing-covers.md): a demo artwork temp file is stale after an hour without a write, and `missing.json` holds back covers that answered 404 for 7 days.
- [11](./issues/11-cap-demo-artwork-download-size.md): demo cover downloads stop at 5 MiB, by `content-length` or while streaming, and count as failed.
- [01](./issues/01-scope-page-wide-skeleton-counts.md): browser tests leave Album artwork out of their Skeleton counts after a load ends.
- [13](./issues/13-demo-page-test-locators-and-card-wording.md): the demo page test finds cards and descriptions by `data-slot` hooks.
- [12](./issues/12-mock-search-escaped-parentheses.md): the mock Album search reads escaped parentheses in OR-groups and field values, and its test takes the queries from searchAlbums.
- [14](./issues/14-lint-role-button-and-input-buttons.md): `discfolio/no-raw-buttons` also fails `role="button"` and submit or button inputs outside `src/components/`
- [03](./issues/03-stop-the-detached-sleeper-when-its-test-fails.md): The detached-start tests stop or bound every program they start, so a test that fails early leaves none running

## Issue order

| Ticket                                                                                                                               | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------ |
| [01: Scope page-wide skeleton counts in browser tests](./issues/01-scope-page-wide-skeleton-counts.md)                               | None       | resolved     |
| [02: Fail fast when the demo exits before it is ready](./issues/02-fail-fast-when-the-demo-exits-before-ready.md)                    | None       | resolved     |
| [03: Stop the detached sleeper when its test fails early](./issues/03-stop-the-detached-sleeper-when-its-test-fails.md)              | None       | resolved     |
| [04: Guard subshells and env prefixes in the branch guard](./issues/04-guard-subshells-and-env-prefixes.md)                          | None       | resolved     |
| [05: Keep the dev indicator hidden after a click navigates](./issues/05-keep-the-dev-indicator-hidden-after-a-click-navigates.md)    | 02         | resolved     |
| [06: Validate recipe values like command-line flags](./issues/06-validate-recipe-values-like-flags.md)                               | 05         | resolved     |
| [07: Stop a worktree's demo in worktree:clean](./issues/07-stop-a-worktrees-demo-in-worktree-clean.md)                               | None       | resolved     |
| [08: Per-session alert mode](./issues/08-per-session-alert-mode.md)                                                                  | None       | resolved     |
| [09: Record the remaining hook input in an interactive session](./issues/09-record-hook-input-interactively.md)                      | 08         | resolved     |
| [10: Unique demo artwork temp files and weekly retries of missing covers](./issues/10-demo-artwork-temp-files-and-missing-covers.md) | None       | resolved     |
| [11: Cap demo artwork download size](./issues/11-cap-demo-artwork-download-size.md)                                                  | 10         | resolved     |
| [12: Parse escaped parentheses in the mock Album search](./issues/12-mock-search-escaped-parentheses.md)                             | None       | resolved     |
| [13: Demo page test locators and card wording](./issues/13-demo-page-test-locators-and-card-wording.md)                              | None       | resolved     |
| [14: Lint role="button" and input buttons](./issues/14-lint-role-button-and-input-buttons.md)                                        | None       | resolved     |
| [15: Fix the two tests that fail in CI](./issues/15-fix-the-tests-that-fail-in-ci.md)                                                | None       | resolved     |
| [16: Keep a leaving result card inside a narrower window](./issues/16-keep-a-leaving-card-inside-a-narrower-window.md)               | None       | needs-triage |
| [17: Start only one demo at a time](./issues/17-start-only-one-demo-at-a-time.md)                                                    | None       | needs-triage |
