# 07: Make the tdd skill optional and name the failing tests of a review fix

**Type:** implementation

**What to build:** Step 3 of [Building a ticket](../../../conventions/implementer.md#building-a-ticket) asks for the result, not the skill. Six of the 14 agents that wrote code or tests in the run of epics 35, 33 and 26 did not load `mattpocock-skills:tdd`, and their reports still named the tests they saw fail.

This ticket also does the work of [35/08](../../35-retro-findings-test-first-ci-and-conventions/issues/08-name-failing-tests-of-a-review-fix.md): a review fix skips step 7, which records the tests seen failing, so nothing records them for a review fix. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Step 3 keeps "Build test-first" and its condition that every new or changed behavior has a test seen failing for the expected reason.
- [x] The skill is named as optional help, in at most one clause.
- [x] Step 9 asks the report of a review fix to name the tests seen failing in step 3 and their failure, with the exemptions of step 7.

## Answer

Step 3 of `implementer.md` keeps "Build test-first" and its condition, and says the `mattpocock-skills:tdd` skill can help. Step 9 asks a review fix's report for the tests seen failing in step 3 and their failure, with the exemptions of step 7. No other doc outside `docs/epics/` mentioned the skill or test-first work.
