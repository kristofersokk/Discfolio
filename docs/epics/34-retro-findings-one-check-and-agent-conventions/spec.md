# 34: Retro findings: one check per ticket and conventions by agent

Status: ready-for-agent

## Problem Statement

The retro of the session that ran epics 29 and 30 on 2026-12-26 found gaps in the checks, the conventions and the agents' commands:

- **The normal check level saves little and misses a lot.** Since epic 29 a full check takes about 117 s and the normal level 70 s, but the rules still split them because a full check used to take 12 to 16 minutes. In 29/01 the normal check passed while 18 app tests were broken; they were found only because the ticket named the app tests. The hook that keeps full checks in the background (30/02) guards against the same old times.
- **Every agent reads every agent's rules.** The workflow conventions are 16 KB, mostly about coordinating epics, merging and design rounds. Nearly every implementer and reviewer read them whole, and the coordinator still repeated the implementer's rules in each prompt.
- **App tests hide races behind fixed waits.** Faster and parallel tests exposed races that a 4.5 s and a 200 ms wait had hidden, the review found a response held for 900 ms, and epic 28 had a 500 ms wait. The rule against them is only prose, and 25 timed waits remain in the app tests, at least ten of them copies of the same 250 ms loop.
- **A failing quick check floods the chat.** Leftover build folders made format and lint print about 110 long lines.
- **Deletes through shell variables are refused.** Claude Code's safety check refused commands like `rm $M/$p` three times, for three agents.
- **Merge commits skip the quick check.** The pre-commit hook from 30/04 does not run for a merge without conflicts, so two branches that each pass can put a failing commit on `main`. CI finds it only after a push.
- **The branch guard still misses prefixes.** `X=1 git switch foo` and `env X=1 git switch foo` pass, although the full-check guard already reads past them.

## Solution

- There are two check levels, quick and full, and every ticket ends with a full check, in the foreground or the background. The normal level and the full-check guard are removed.
- The conventions are split by the agent that needs them, with the code and UI rules as shared reference.
- A lint rule refuses timed waits in app tests unless a comment gives the reason.
- A failing check prints a short extract, and the rest stays in its log.
- The development docs say how to write a delete that the safety check accepts.
- The branch guard reads past environment prefixes.
- A merge without conflicts runs the quick check before it is committed.

## User Stories

1. As an agent finishing a ticket, I want one full check that includes the app tests, so that a ticket never passes with the app broken.
2. As an agent, I want to run the full check in the foreground when nothing else is waiting, so that I do not need a background command and its notification for two minutes of work.
3. As the user, I want the full check to warn when it takes longer than 5 minutes, so that it does not slowly become long again.
4. As the user, I want every branch switch in the main folder blocked behind `env` and `NAME=value` prefixes too, so that my running app never changes branch.
5. As an implementer, I want one file with only the rules for implementing a ticket, so that I start with the context I need.
6. As a coordinator, I want one file with the rules for running epics, so that I can point a subagent to its own file instead of repeating rules in the prompt.
7. As a reviewer, I want one file with what a review checks, so that standards are enforced at review and not carried by every implementer.
8. As an agent planning, triaging or running a retro, I want the rules for writing epics and tickets in one file, so that I do not read about merges and worktrees.
9. As a developer, I want each rule in one place, so that changing it is one edit.
10. As a developer, I want a timed wait in an app test to fail lint unless it says why it is needed, so that races are not hidden.
11. As a developer, I want the app tests to share one way of waiting for a server to start, so that the same loop is not copied into every file.
12. As an agent, I want a failing check to print a short extract, so that one mistake does not fill my context.
13. As an agent, I want to know how to write a delete that the safety check accepts, so that I do not lose a command to a refusal.
14. As the user, I want a merge whose result fails the quick check to be refused, so that `main` does not get a failing commit from two passing branches.

## Implementation Decisions

- 01, one check per ticket:
    - `check:normal`, `test:normal` and the runner's normal level are removed. The levels are quick and full.
    - The full check runs once per ticket, after merging the integration branch into the ticket branch, and on the integration branch before the merge into `main`, unless that exact commit has already passed. It may run in the foreground with a 10-minute timeout.
    - The warning for a run over 5 minutes moves to the full level.
    - `scripts/full-check-guard.mjs`, its settings entry and its tests are removed. The shared command reading in `scripts/shell-commands.mjs` stays, since the branch guard uses it.
    - The branch guard takes over the guard's reading of prefixes (`env`, `NAME=value` and the others it knows) before the guard is deleted. This is the work of 26/04.
    - App tests keep their `.app.test.ts` name and `apptest:check` keeps its rules, because the name says which files need the test build. Messages and comments that give the normal level as the reason are reworded.
- 02, conventions by agent:
    - `docs/conventions/` holds one file per kind of agent: `always.md` (every session), `coordinator.md` (runs epics: claims, worktrees, several epics, subagents and models, merges, design rounds, alert mode, asking for a retro), `implementer.md` (builds a ticket: base branch, dependencies, checks, resolving, commits, what to leave behind and report), `reviewer.md` (what a review checks) and `planner.md` (writes and triages epics and tickets: numbering, maps, statuses, follow-ups).
    - `code.md` and `ui.md` stay as shared reference by subject. The implementer and reviewer files say when to read each.
    - `workflow.md` is removed once each of its rules has moved. A rule that several agents need is written in one file, and the others link to it.
    - The agent roles are listed in `docs/conventions.md` and CLAUDE.md, each with the condition for reading its file.
    - `docs/agents/issue-tracker.md` keeps its path, because the Matt Pocock skills read it. It keeps the tracker's format and commands, and the role files link to it instead of repeating it.
    - The project skills, script comments and open epics that point to `workflow.md` point to the right new file.
- 03, timed waits: a rule in `scripts/lint/discfolio-plugin.mjs`, on for `tests/**/*.app.test.ts`, refuses `waitForTimeout` and a promise that only waits on `setTimeout`, including the `node:timers/promises` form. An exception needs a disable comment with a reason. Loops that wait for a server to start move to one helper in `tests/support/`.
- 04, short failures: the check runner limits both the number and the length of the lines it prints for a failing check, and says how many it left out and in which log they are.
- 05, deletes: the Agent shells section of the development docs says to delete by a literal path or with `"${VAR:?}"`, and that the safety check refuses a target that could expand to a root folder.
- 06, merge commits: `.githooks/pre-merge-commit` runs the same script as `pre-commit`, so the two cannot drift apart. A refused merge stays in progress, and `git commit` finishes it through `pre-commit`.

## Testing Decisions

- A good test here checks what a command or rule decides, through exported functions or fixtures, not how it is built.
- 01: the check runner's tests cover the two levels and the warning, and the branch guard's tests cover each prefix, in Bash and PowerShell where both have it.
- 02 changes docs only. Its Answer lists every rule of `workflow.md` with the file it moved to, or says why it was dropped.
- 03: fixtures for each refused form, a disable with a reason and a disable without one, as `tests/no-raw-buttons-lint.test.ts` does.
- 04: a long output with long lines, tested through the check runner's exported functions.
- 05 needs no test.
- 06: the Git hook tests cover the merge hook in a throwaway repository, as they do `pre-commit`.

## Out of Scope

- Queueing overlapping full checks, which is 31/03.
- Timed waits in tests that are not app tests.
- Splitting `browser.app.test.ts`, the slowest test file.
- The quick check on rebases, cherry-picks and fast-forwards: Git has no hook that checks each result before it is made, and the workflow merges instead.

## Further Notes

- From the retro of epics 29 and 30 on 2026-12-26. The user approved all its findings, chose to remove the normal level and the guard, and chose to split the conventions by agent.
- The retro also moved 26/07 to 31/06, with new evidence, and took 26/04 into 01.
- 06 was added at triage on 2026-12-26 and replaces the follow-up [30/07](../30-retro-findings-claims-and-check-hook/issues/07-check-merge-commits-rebases-and-cherry-picks.md).
- Runs before [epic 31](../31-retro-findings-hooks-maps-and-shells/spec.md), whose tickets add rules to the files that 02 creates and whose 03 queues the full checks that 01 makes more common.
