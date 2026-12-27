# 36: Retro findings: CI results, ticket landing and commit subjects

Status: resolved

## Problem Statement

The retro of the session that ran epics 35, 33 and 26 on 2026-12-26 read the transcripts of the session and its subagents and found six gaps. Follow-up 35/07 joins them, because it changes the same script as two of them. A later triage added the follow-ups in the last five points:

- **CI fails unnoticed, and agents cannot read why.** Four pushes in a row failed from 14:22 on. It came out only when the coordinator looked after a later push, and the user then had to paste the log, because GitHub shows logs only when signed in. `gh` is not installed.
- **`worktree:clean` removes a worktree whose branch is not merged.** The merge of 26/09 stopped on a conflict, the coordinator's command hid that, and the cleanup deleted the worktree. The branch was kept, but the files Git ignores were gone.
- **`worktree:clean` can stop an unrelated process**, because its folder match checks only the character after the folder (35/07).
- **Landing a ticket is typed by hand.** The coordinator wrote the same merge, clean and new worktree more than ten times, and one of those runs went wrong as above.
- **Each agent works out Linux testing again.** At least three agents set up their own way to run code in WSL. 26/15, which had to, took about 25 minutes and 141,000 tokens. Tests that run only on Linux ran first in CI.
- **Nothing checks commit subjects.** One commit claimed three epics without the `NN: ` prefix [Always](../../conventions/always.md) asks for.
- **The instruction to load the `tdd` skill may do nothing.** Six of the 14 agents that wrote code or tests did not load it, and their reports still named the tests they saw fail, as 35/01 asks.
- **Two demos can start at once**, and `npm run demo -- --stop` then stops only one (26/17).
- **The status tool can leave the epic map unformatted, and accepts epics that block each other** (33/05, 33/06).
- **The branch guard misses some forms of switching the main folder's branch** that an agent might plausibly type (34/07, 34/08).
- **The commit hook does not notice outdated dependencies** (34/09).
- **Nothing records the tests seen failing for a review fix** (35/08).

## Solution

- CI reports each failing test where it can be read without signing in, and `npm run ci:status` waits for a pushed commit's run and prints its result.
- `worktree:clean` matches folders exactly and keeps a worktree whose branch is not merged.
- `npm run ticket:land` merges a finished ticket, cleans its worktree and creates the next one, stopping at the first failure.
- `npm run test:linux` runs test files in WSL.
- A `commit-msg` hook checks the prefix of commits that change an epic.
- Building a ticket asks for tests seen failing and leaves the skill optional, and a review fix's report names those tests.
- A demo claims its record before anything else, so a second one sees it.
- The status tool formats the epic map after removing a row, and refuses a blocker cycle.
- The branch guard blocks the likely forms it misses today.
- The commit hook refuses outdated dependencies and says to run `npm ci`.

## User Stories

1. As the user, I want a failed CI run to be noticed and explained by the agent that landed the epic, so that I do not have to find it or paste its log.
2. As the user, I want `worktree:clean` to keep unmerged work, so that a failed merge never costs files.
3. As the user, I want `worktree:clean` to stop only processes of its own worktree, so that none of my programs is stopped.
4. As a coordinator, I want one command that lands a ticket and stops at the first failure, so that a conflict cannot be missed.
5. As an implementer on Windows, I want one command that runs a test file on Linux, so that code for Linux is tested before CI.
6. As the user, I want every commit on an epic to carry its number, so that the history can be followed.
7. As an implementer, I want the steps to ask only for what matters, so that they stay short.
8. As the user, I want `npm run demo -- --stop` to stop the only demo of a checkout, so that none is left running.
9. As a planner, I want the status tool to keep the epic map formatted and free of cycles, so that commits pass and every epic can become ready.
10. As the user, I want the main folder to stay on `main` when an agent mistypes a command, so that my dev and demo runs are not disturbed.
11. As an implementer, I want to be told to run `npm ci` when dependencies are outdated, so that I do not chase misleading errors.

## Implementation Decisions

- 01: The work of 35/07, with the fix it suggests.
- 02: A worktree whose branch is not merged, by the script's own meaning of merged, is kept before anything in it is stopped or deleted. `--discard` removes the worktree and still keeps the branch.
- 03: `npm run ticket:land -- <worktree> [--next <name> <branch>]` fast-forwards the integration branch to the ticket's branch, runs `worktree:clean`, and with `--next` creates the next worktree and branch from the integration branch. Where a fast-forward is not possible, it changes nothing and says to merge the integration branch into the ticket's branch first, which implementers do anyway.
- 04: In GitHub Actions the check runner also prints an `::error` annotation for each failing test or check, up to the 10 that GitHub keeps for a step. `npm run ci:status` reads the public GitHub API without credentials, finds the run of the current commit of `origin/main`, waits for it, and prints its result, link and annotations. [Landing an epic](../../conventions/coordinator.md#landing-an-epic) says to run it after the user has pushed.
- 05: `npm run test:linux -- <test files>` copies the tracked and new files of the worktree into a folder of its own in WSL, without `.env` files, uses the Node.js version of `.nvmrc` from a cache there, runs the test files and removes the copy. It installs nothing system-wide and does not depend on the login shell, which is fish on the user's machine. Without WSL it says so and fails.
- 06: The hook requires `NN: ` or `NN/MM: ` with the number of an epic whose folder the commit changes. By the user's decision on 2026-12-27 it also accepts a list of epics and ranges, such as `28, 30: ` or `21-22, 24: `, when one of them is such an epic. Commits that change no epic folder and merge commits are not checked. Triage and new epics can change several epics in one commit, so one of the numbers is enough. The coordinator conventions say that each epic is claimed in a commit of its own.
- 07: Step 3 of [Building a ticket](../../conventions/implementer.md#building-a-ticket) keeps its condition that every new or changed behavior has a test seen failing, and names the skill as help that is optional. Step 9 asks a review fix's report for the tests seen failing.
- 08: The record is created with the `wx` flag before the cleanup of old folders, and an existing record counts as another demo unless it is stale.
- 09: `setStatus` uses the script's `formatMap`. The cycle check follows the blockers in the epic map before anything is written.
- 10: The guard catches mistakes, not deliberate ways around it. The ticket lists the forms to close and those left open on purpose.
- 11: The hook compares `package-lock.json` with `node_modules/.package-lock.json`, ignoring optional packages that npm skipped.

## Testing Decisions

- 01, 02 and 03 are tested on temporary repositories, as `tests/worktree-clean.test.ts` does.
- 04 tests the annotations through the check runner's functions, and `ci:status` with a stubbed API: a passed run, a failed one, one still running, and none found.
- 05 tests how the file list and the command are built on every platform. The Answer records a real run in WSL.
- 06 tests the hook's function with commit subjects and changed files.
- 07 changes docs only.
- 08 tests a second start between the look and the record.
- 09 is tested on temporary maps, 10 through `checkCommand`, and 11 with small lockfiles.

## Out of Scope

- Signing in to GitHub or installing `gh`.
- Pushing automatically: the user decides when `main` is pushed.
- Finding what briefly holds a worktree's folder after its agent has reported: the retries get past it.

## Further Notes

- Written from the retro on 2026-12-26 with the user's approval of all six findings and of adding 35/07, which it replaces.
- Tickets 08 to 11 and the review fix part of 07 were added in the follow-up triage on 2026-12-26. They replace 26/17, 33/05, 33/06, 34/07, 34/08, 34/09 and 35/08.
- Can run beside epic 27, which changes the app.
