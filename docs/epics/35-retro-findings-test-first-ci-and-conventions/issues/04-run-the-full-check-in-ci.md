# 04: Run the full check in CI

**Type:** implementation

**What to build:** A new fast check is registered in one list. Today it is also added to the CI workflow and to lists in the conventions, as 31/07 and 31/12 did, and a missed one lets CI and the local check differ. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The CI workflow runs `npm run check` instead of listing the checks.
- [x] When a check fails in CI, `.scratch/check-logs/` is uploaded as an artifact, so that its whole output can be read.
- [x] Landing an epic in the [coordinator conventions](../../../conventions/coordinator.md#landing-an-epic) says that the full check runs everything CI does, without listing the checks.
- [x] The table in [Check levels](../../../conventions/implementer.md#check-levels) points to the list in `scripts/check-runner.mjs` instead of naming each fast check.
- [x] The Answer says that the first CI run after the next push is still to be looked at.

## Answer

The workflow runs `npm run check` after the same setup as before, and uploads `.scratch/check-logs/` as the `check-logs` artifact when a step has failed (`include-hidden-files`, because `.scratch` starts with a dot).

Seen failing first, in `tests/ci-workflow.test.ts`: "CI runs the full check instead of listing the checks" (`runs npm run check`, the workflow had one step per check) and "CI uploads the check logs when a check fails" (`undefined` instead of `failure()`, there was no upload step).

Comparing the old steps with the runner's list:

- Kept, as the full check does not do them: checkout, Node setup with the npm cache, `npm ci` and `npx playwright install --with-deps chromium`. The workflow set no environment variables.
- The eleven replaced steps are the runner's eleven checks, in the same order.
- A failure now behaves differently. All fast checks run even when one fails, the slow ones are then skipped, and `build` and `test:standalone` still run after a failed `test`.
- The CI log now has one line per check and, for a failure, a short extract; a passing check's output is no longer shown, and nothing of a check shows until it ends. A job that is cancelled or times out uploads no logs.

`docs/development.md` also listed what CI runs, and now names `npm run check`.

Still to come: the first CI run after the next push, to be looked at. Neither the workflow nor the upload has run on GitHub. `actions/upload-artifact@v7` is the version its README used on 2026-12-26.
