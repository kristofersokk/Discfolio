# 04: Report CI results to agents

**Type:** implementation

**What to build:** The agent that landed an epic learns whether CI passed, and why not, without the user's help. Four pushes failed unnoticed on 2026-12-26, and the log could be read only when signed in. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] In GitHub Actions, `npm run check` prints an `::error` annotation for each failing test, or for the check when it has no tests, up to 10. Outside GitHub Actions its output is unchanged.
- [x] `npm run ci:status` waits for the run of the commit at `origin/main` and prints its result, its link and the annotations of a failed run. It exits with an error when the run failed, was not found or did not finish in time.
- [x] It uses the public GitHub API without credentials, stays under the limit of 60 requests an hour, and says so when that limit is reached.
- [x] [Landing an epic](../../../conventions/coordinator.md#landing-an-epic) says to run it after the user has pushed, and to report a failure with its cause.
- [x] The Answer says that annotations on a real failed run are still to be seen.

## Answer

In GitHub Actions `npm run check` ends with `::error` annotations: one for each test in the summary of failing tests, with its name, file, line and error, or one for a failed check without that summary, with the start of its extract. Every failed check keeps at least one of the 10, and the last annotation says how many failures were left out. A test file that failed outside its tests is explained by what it printed, because Node.js then reports only `'test failed'`.

`npm run ci:status` reads the runs of `ci.yml` for pushes to `main`. It asks once a minute, waits up to 3 minutes for the run to appear and up to 30 for it to finish (runs have taken up to 20), so one wait makes about 35 requests. The limit is shared by everything on the same internet address, so two waits at once can reach it; the command then says so, and when it ends. It uses the local `origin/main`, which a push from this machine updates, and says when `main` has commits that are not pushed.

Tests seen failing first, against stubs that return nothing: all 8 in `tests/check-annotations.test.ts` (no annotations returned or printed) and all 12 in `tests/ci-status.test.ts` (no result, output or requests).

Tried against the real API: the run of 155c4806 was reported as passed, and the failed run of dde2165d with the only annotation it has, `Process completed with exit code 1.`

**Still to be seen:** the new annotations on a real failed run. No run with this change has failed on GitHub yet, so their form follows GitHub's documentation and the source of its toolkit and runner only.
