# 01: Run changed browser tests on Linux before landing

**Type:** implementation

**What to build:** `npm run test:linux -- --changed` runs the browser tests that an epic changed, and landing an epic that changes what the user sees includes it. The failure this prevents is [CI's run for 4bbae4d](https://github.com/kristofersokk/Discfolio/actions/runs/52053395999), fixed in b0130ac. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The Answer records whether `test:linux` catches the flaw of epic 22: `tests/release-picker-tabs-browser.app.test.ts` as of 4bbae4d, run on the code of 4bbae4d. If it passes there, the run gets the fonts that CI has, from its cache folder and without installing anything system-wide, until it fails as in CI.
- [x] `--changed` runs every `*-browser.app.test.ts` that is new or differs from the merge base with `main`, committed or not. With none, it says so and succeeds.
- [x] [Landing an epic](../../../conventions/coordinator.md#landing-an-epic) asks for this run, after the full check, for an epic that changes what the user sees. [Development](../../../development.md#tests-on-linux-from-windows) describes the option.

## Answer

**`test:linux` catches the flaw of epic 22 as it was.** `tests/release-picker-tabs-browser.app.test.ts` of 4bbae4d, run in WSL on the code of 4bbae4d, failed with CI's message: `1280px: Unknown is covered`. So the run gets no extra fonts. Test builds do not download Inter, so their pages use the fonts of the system. WSL here (Ubuntu 22.04) has the Liberation, DejaVu and Ubuntu fonts, but not the other ones that Playwright recommends.

**`--changed`** compares the files in the worktree with the merge base of `HEAD` and `main`, and adds new files that Git does not track. It takes no other arguments. A changed helper in `tests/support/` does not select the tests that use it. On `main` after the merge nothing differs, so [Landing an epic](../../../conventions/coordinator.md#landing-an-epic) asks for the run on the integration branch, before the merge.

**Seen failing.** In `tests/linux-tests.test.ts`, the test of the selection failed with `changedBrowserTests is not a function`, and that of a run without changed tests with `Not a test file: --changed`.

**Real runs.** With a temporary edit to the test of the Release picker, `--changed` ran it and `tests/shot-browser.app.test.ts`, which this epic changed: 4 passed. `tests/linux-tests.test.ts` also passed on Linux.
