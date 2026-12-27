# 38: Retro findings: Linux tests, the test queue and design rounds

Status: ready-for-agent

## Problem Statement

The retro of the run that built epics 20 to 24, 27, 32, 36 and 37 on 2026-12-27 read the transcripts of the session and its 64 subagents and found six gaps:

- **Browser tests run on Linux only in CI.** The first push with epic 22 failed there: with the fonts on CI, choosing the last format tab with the arrow keys left it 2 to 3 pixels under the fade. The local full check passed, because it uses the fonts of Windows. `npm run test:linux` existed, but [Check levels](../../conventions/implementer.md#check-levels) asks for it only for paths, processes, signals and file modes.
- **`npm test` does not wait for a full check.** Agents twice ran tests beside the full check of another worktree, because their command printed a warning about the lock and went on. Tests that overlap cause false timeouts. Only prose forbids it.
- **Screenshots get red outlines.** The user finds that they block the view, most of all when the change is itself an outline. [UI](../../conventions/ui.md) asks for them twice, and `npm run shot` draws them by default.
- **The coordinator's shell drifted into worktrees.** A bare `cd` moved it there twice, once for 45 minutes. One subagent's command was refused because its working folder, inherited from the coordinator, had been removed. At the end, `worktree:clean` could not remove the worktree that the session itself was in. The rule in [Worktrees](../../conventions/coordinator.md#worktrees) did not prevent it.
- **Epics that changed the look had no design ticket.** In epics 20 and 22 the coordinator had to add the design rounds during the run.
- **Every agent wrote its own script for comparison sheets.** At least six agents and the coordinator each put screenshots side by side with code of their own. `npm run shot` also cannot hold a loading state, so agents scripted that by hand too.
- **A mistyped name can remove a worktree in use.** `ticket:land` and `worktree:clean` take a branch without commits for one that has landed (found in the review of epic 36).

## Solution

- Before a UI epic lands, the browser tests it changed run on Linux, with fonts like those on CI.
- Every test run takes the turn that the full check and `test:linux` already take.
- `npm run shot` draws outlines only when asked, and the conventions ask for a label that says what changed.
- The branch guard refuses a command that would leave the coordinator's shell in a worktree.
- A spec that changes the look plans its design ticket first.
- `npm run sheet` puts labelled screenshots on one sheet, and `npm run shot` can hold a request to show a loading state.
- `ticket:land` and `worktree:clean` keep a worktree whose branch never had a commit.

## User Stories

1. As the user, I want a UI epic tested on Linux before I push it, so that CI does not fail over fonts.
2. As the user, I want tests never to overlap with a full check, so that no time goes into false timeouts.
3. As the user, I want clean screenshots with a short label, so that I can see the design I am choosing.
4. As a coordinator, I want to be stopped before my shell moves into a worktree, so that the worktree can be cleaned and subagents start in a folder that stays.
5. As the user, I want design choices put to me before the build starts, so that nothing is built twice.
6. As a prototype agent, I want one command that makes a comparison sheet, so that I spend my time on the designs.
7. As a coordinator, I want a worktree without commits kept, so that a mistyped name does not stop the agent working there.

## Implementation Decisions

- 01: `npm run test:linux -- --changed` runs the browser tests (`*-browser.app.test.ts`) that differ from `main`. [Landing an epic](../../conventions/coordinator.md#landing-an-epic) asks for it for an epic that changes what the user sees. The user accepted that landing such an epic takes a few minutes longer. The Answer of [36/05](../36-retro-findings-ci-results-and-ticket-landing/issues/05-run-tests-on-linux.md) says that WSL lacks fonts that CI installs, so the ticket first makes sure that the run would have caught the flaw of epic 22.
- 02: The turn is taken in `scripts/run-tests.mjs`, so it covers `npm test` and `npm run test:files`. The full check already holds the turn when it starts its tests, and must not wait for itself. Two plain test runs also wait for each other, as `test:linux` runs do.
- 03: `--outline` stays as an option for the rare picture that needs it. Without it, nothing is outlined.
- 04: Subagents share the coordinator's session and use `cd <worktree> && …` in every command, which must keep working. The ticket first records whether the hook input tells a subagent from the coordinator. If it does not, the ticket stops at `needs-info` with what was found.
- 05: A design ticket (`Type: design`) blocks the tickets that build what it decides. A change with one sensible answer needs none, as with review fixes in [Design rounds](../../conventions/coordinator.md#design-rounds).
- 06: The sheet has one row per change and one column per candidate, such as Today, A and B, with a label above each picture and nothing drawn over the pictures.
- 07: `worktree:clean --discard` is the way to remove such a worktree on purpose.

## Testing Decisions

- 01, 02 and 06 are tested through their scripts' functions, as `tests/linux-tests.test.ts` and `tests/run-tests.test.ts` do; 02 also with a lock held by another process.
- 03 tests that no element is outlined by default.
- 04 is tested through `checkCommand` with recorded hook input, and tried once in a real session, as [Reviewer](../../conventions/reviewer.md#checks-only-a-review-makes) asks.
- 05 changes docs only.
- 07 is tested as `tests/ticket-land.test.ts` and `tests/worktree-clean.test.ts` do.

## Out of Scope

- Running every browser test on Linux before landing: CI does that after the push.
- Changing the CI workflow.
- Visual regression tests.

## Further Notes

- Written from the retro on 2026-12-27 with the user's approval of all six findings.
- 07 was added on 2026-12-27 in the follow-up triage with the user. It replaces 36/12, which was resolved at triage.
