# 30: Retro findings: claims on main, check hook and term placement

Status: ready-for-agent

## Problem Statement

The retro of the check-levels planning session on 2026-12-26 found three gaps:

- **Claims are not on `main`.** Epic 19's `claimed` status was committed only on its integration branch, so `main`'s epic map still showed it as `ready-for-agent` while two of its tickets were done. An agent picking the next epic from `main` would start it again, and a planner places new epics around it as if no work had begun.
- **The full check can still run in the foreground.** The rule that the full `npm run check` runs in the background is only written down, and agents keep breaking it. A foreground full run is cut off by the 10-minute command limit or blocks the session.
- **Development terms have no stated home.** The domain-modeling skill sends new terms to the glossary, but `docs/glossary.md` holds only music-collection terms, so an agent proposed adding "app test" there.

## Solution

- An epic's claim is committed to `main` before its integration branch is made, and `npm run status:check` fails when an integration branch exists for an epic that `main` does not show as `claimed`.
- A PreToolUse hook blocks a foreground run of the full `npm run check` and tells the agent to run it in the background.
- The glossary and the domain docs say that development terms, such as check levels and app tests, are defined in the conventions.

## User Stories

1. As an agent picking the next epic, I want `main`'s epic map to show every epic that is in progress as `claimed`, so that I never start one twice.
2. As an agent planning new epics, I want `main` to show which epics are underway, so that I place new epics correctly without inspecting worktrees.
3. As an agent, I want `status:check` to fail when an integration branch exists for an epic `main` does not show as claimed, so that a missed claim is caught by the checks.
4. As an agent, I want a foreground full `npm run check` blocked with a message telling me to run it in the background, so that I cannot cut off or block my session by mistake.
5. As an agent, I want `check:quick`, `check:normal` and named checks to run in the foreground freely, so that the hook blocks only the long run.
6. As an agent doing domain modeling, I want the glossary to say where development terms go, so that I put them in the conventions.

## Implementation Decisions

- 01: [Workflow](../../conventions/workflow.md) says to commit `npm run status -- NN claimed` to `main` before making the epic's integration branch. `status:check` lists local `integration/NN-*` branches and fails, naming the epic, when `main`'s epic map does not show that epic as `claimed`. Resolved epics whose integration branch was not yet deleted pass.
- 02: A new PreToolUse hook on Bash and PowerShell, beside the branch guard, denies a command that runs `npm run check` with no level and no named checks when the tool input does not set `run_in_background`. It reads the command text the same way the branch guard does. Its message names the background run. [Always](../../conventions/always.md) points to the hook as the enforcement of the rule.
- 03: The glossary's introduction and [domain docs](../../agents/domain.md) say that development terms are defined in the [conventions](../../conventions.md), and the glossary holds only music-collection terms.

## Testing Decisions

- 01 is tested through `scripts/epic-status.mjs`'s exported functions with a fixture epic tree and a given list of branch names, as the existing status tests do.
- 02 is tested against recorded hook inputs, as `tests/hook-input.test.ts` and `tests/branch-guard.test.ts` test the branch guard: foreground full check denied, background full check allowed, `check:quick`, `check:normal` and named checks allowed.

## Out of Scope

- Changing epic 19's status on `main` by hand; its claim lands when 19 merges, or the user commits it sooner.
- The check levels themselves, which are [epic 28](../28-check-levels/spec.md).

## Further Notes

- The retro's fourth finding, moving the end-of-grilling hand-off rule into Always, was fixed in `6edae25`; its fifth, recording check timings, is ticket [28/04](../28-check-levels/issues/04-record-check-and-test-file-timings.md).
- 02 relies on the level names from epic 28, so this epic waits for it.
