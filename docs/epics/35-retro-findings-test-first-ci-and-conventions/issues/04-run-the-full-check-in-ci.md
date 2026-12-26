# 04: Run the full check in CI

**Type:** implementation

**What to build:** A new fast check is registered in one list. Today it is also added to the CI workflow and to lists in the conventions, as 31/07 and 31/12 did, and a missed one lets CI and the local check differ. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The CI workflow runs `npm run check` instead of listing the checks.
- [ ] When a check fails in CI, `.scratch/check-logs/` is uploaded as an artifact, so that its whole output can be read.
- [ ] Landing an epic in the [coordinator conventions](../../../conventions/coordinator.md#landing-an-epic) says that the full check runs everything CI does, without listing the checks.
- [ ] The table in [Check levels](../../../conventions/implementer.md#check-levels) points to the list in `scripts/check-runner.mjs` instead of naming each fast check.
- [ ] The Answer says that the first CI run after the next push is still to be looked at.
