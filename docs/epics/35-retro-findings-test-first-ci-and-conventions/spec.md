# 35: Retro findings: test-first proof, CI and shorter conventions

Status: resolved

## Problem Statement

The retro of the session that ran epic 31 on 2026-12-26 read the transcripts of its nine subagents and found six gaps:

- **Agents skip test-first work unnoticed.** Step 3 of [Building a ticket](../../conventions/implementer.md#building-a-ticket) asks for the `tdd` skill, but only two of the six agents on code tickets loaded it (31/03 and 31/07). The agents of 31/07 and 31/12 reported writing the tests and the script in one step, and the review then found a hole in 31/07's link check that had to be fixed. Nothing asks for proof that a test failed first.
- **The process listing for Linux and macOS has never run.** Epic 31's review fixes rewrote the `ps` branch of `scripts/processes.mjs`, which `worktree:clean` uses to choose what to stop. It was built on Windows, where that branch cannot run, and no rule asks the user to push so that CI tries it.
- **The review rules do not mention scripts that can do damage.** The review found that `worktree:clean` could stop an unrelated process whose id was reused, but only because the coordinator's prompt pointed there.
- **A new fast check is registered in many places.** 31/07 and 31/12 each edited `package.json`, the check runner, its test, the CI workflow and two conventions files. A missed one lets CI and the local check drift apart.
- **Step 6 of Building a ticket is too long.** It is 17 lines, mostly about a check still queued at its 10-minute timeout, which happened to no full check in epic 31.
- **Small docs tickets cost as much as code tickets when each gets its own agent.** One agent did six of them for about 92,000 tokens; agents with one ticket used 90,000 to 128,000 each.

## Solution

- A code ticket's Answer names the failure seen before the code was written, and the reviewer checks that it does.
- The `ps` output is parsed by a function of its own, tested with recorded output on every platform, and landing an epic ends by asking the user to push.
- The reviewer tries every script that stops processes or deletes files against the cases that do damage.
- CI runs `npm run check`, and the docs name the check level instead of listing the checks.
- Step 6 keeps the instruction, and the queued case moves to Check levels.
- The coordinator gives an epic's small docs tickets to one subagent.

## User Stories

1. As the user, I want proof that new tests failed before the code was written, so that a test that can never fail is noticed.
2. As a reviewer, I want that proof in the ticket's Answer, so that I can check it without the agent's transcript.
3. As a developer on Linux or macOS, I want the process listing tested with real `ps` output, so that `worktree:clean` stops only what it should.
4. As the user, I want to be asked to push when an epic has landed, so that CI tests it on Linux soon after.
5. As the user, I want scripts that stop processes or delete files tried against the cases that do damage, so that none stops my programs or deletes my files.
6. As an agent adding a fast check, I want to register it in one list, so that CI and the local check cannot differ.
7. As a developer, I want a failed CI run to show enough of the failing check's output, so that I do not have to reproduce it locally.
8. As an implementer, I want step 6 to say only what every ticket needs, so that the rare case does not bury it.
9. As the user, I want small docs tickets done together, so that they cost less of my usage.

## Implementation Decisions

- 01: Step 3 of Building a ticket is done when each new or changed behavior has a test that was seen failing for the expected reason. The ticket's Answer names those tests and their failure in a line or two. Docs-only tickets and changes to tests alone are exempt. [Reviewer](../../conventions/reviewer.md) gains the matching check.
- 02: `listProcesses` in `scripts/processes.mjs` hands the `ps` output to an exported function that returns the processes. [Landing an epic](../../conventions/coordinator.md#landing-an-epic) says that the message reporting a landed epic asks the user to push `main`, naming anything that only CI can test.
- 03: The rule goes under Checks only a review makes. It is a judgement, so it is not a lint rule.
- 04: The CI workflow replaces its list of check steps with `npm run check`. The runner prints only a short extract of a failure, so CI also uploads `.scratch/check-logs/` when a check fails. The check runner's list is then the only one. Landing an epic says that the full check runs everything CI does, and the Check levels table no longer names each fast check.
- 05: Only the wording moves; the behavior stays as 31/08 decided.
- 06: The rule joins [Subagents](../../conventions/coordinator.md#subagents), beside the one about a fresh subagent for each unrelated ticket. Each ticket keeps its own claim, commit and Answer.

## Testing Decisions

- 02 is tested through the exported parsing function with recorded `ps` output from Linux and macOS, as the other script tests use fixtures.
- 04 is tested by the check runner's existing tests. The first CI run after a push shows that the workflow works, and the ticket's Answer says that this run is still to come.
- 01, 03, 05 and 06 change docs only and need no tests.

## Out of Scope

- Finding what briefly holds a worktree's folder after its agent has reported: the retries of 31/06 get past it.
- Pushing automatically: the user decides when `main` is pushed.

## Further Notes

- Written from the retro on 2026-12-26 with the user's approval of all six findings.
- Needs only epic 31, which is resolved. Epics 33 and 26 change other parts of the same conventions files, so this epic can run beside them.

## Comments

### Review, 2026-12-26

Fixed:

- **The process listing** has `ps` print start times in UTC and reads them as UTC, so a start in the hour repeated when daylight saving ends is no longer read up to an hour early. A process whose command line contains a carriage return or a line separator is listed too.
- **A test title** in `tests/processes.test.ts` says that a process without a readable start time is never matched by its command line, instead of never stopped: it can still match by its working folder.
- **[Implementer](../../conventions/implementer.md#building-a-ticket)** says which steps a subagent with several small docs-only tickets repeats for each.

Recorded for triage:

- [07](./issues/07-match-worktree-folders-exactly.md): `worktree:clean` can stop a process of another folder whose path contains the worktree's.
- [08](./issues/08-name-failing-tests-of-a-review-fix.md): nothing records which tests of a review fix were seen failing first.
