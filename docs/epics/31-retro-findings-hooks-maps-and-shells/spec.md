# 31: Retro findings: hook processes, map conflicts, check overlap and shells

Status: resolved

## Problem Statement

The retro of the session that ran epics 25, 17, 18 and 19 on 2026-12-26 found the first five gaps, and the retro of epics 29 and 30 the same day added the sixth. The retro of epic 34, also that day, added the rest:

- **Hooks lose their child processes.** Claude Code kills a hook's whole process tree when the hook exits. The alert window was started as a detached child of the hook, so it never showed during epics 25 and 17, although the hook log showed it firing with a reason. 25/10 fixed it by starting the window through WMI, but no doc says why, and the unit test checks only the command it builds. The next hook that starts a process will repeat the mistake.
- **Map files conflict on almost every parallel merge.** Parallel ticket branches, epic branches and triage on `main` all edit the same status cells in the epic maps. The conflicts were resolved by hand three times in that session, and epic 19's merge into `main` took a long resolution. Epic 30's claim rule covers only the missing claim.
- **Two full checks at once fail sound tests.** With parallel tickets, several full checks ran together, and `artist-browser.app.test.ts` timed out under the load, then passed alone. Each false failure cost a diagnosis and a rerun. Epic 28 makes full checks rarer but still lets two overlap.
- **The coordinator's shell drifts into worktrees.** A bare `cd` in the Bash tool persists, so commands meant for the main folder ran in a worktree several times. Agent shells in the development docs covers command syntax, not this.
- **Agents leave background commands running.** The coordinator had to stop several background commands after their agents had reported. The rule names only the demos and dev servers implementers start.
- **`worktree:clean` stops halfway.** It failed with EPERM in 4 of 12 cleanups in epics 29 and 30, and left merged branches behind. In epic 34 it was 5 of 8.
- **Broken links go unnoticed.** No check covers Markdown links. Two agents in epic 34 wrote throwaway checkers, and 11 file links are dead.
- **Background full checks wake the coordinator for nothing.** A subagent that waits for one stops with an empty report, nine times in epic 34.
- **Browser tests compare positions read in separate steps.** The page can move in between, which failed a full check in 34/01. At least three more places do it.
- **The safe-delete rule reaches only implementers.** The one refused delete in epic 34 was the reviewer's.
- **Docs-only tickets run the whole test suite**, although the epic's last full check covers them.
- **A bare disable comment hides every lint rule**, the project's own included.

## Solution

- The development docs say that a hook's processes die with it and how to start one that must outlive it, and the reviewer checks that such a hook was tried in a real session.
- `npm run status -- --sync` rebuilds every map's status cells and the Open follow-ups table from the spec and ticket `Status:` lines, so a map conflict is resolved by keeping both sides' rows and syncing.
- A run that includes the full `test` check waits for any other such run on the machine, saying which worktree it waits for.
- The workflow says the coordinator stays in the main folder, using `git -C` and subshells.
- The workflow says implementers stop every process and background command they start before reporting.
- `npm run worktree:clean` stops the worktree's demo, waits out a brief hold on the folder, and finishes a removal that stopped halfway.
- A fast check fails on broken Markdown links, and another on lint disable comments that name no rule.
- Implementers run the full check in the foreground, and a ticket that changes only Markdown ends with the quick check.
- Browser tests read compared positions in one step, and the testing rules say so.
- Always points every agent to the safe-delete rule.

## User Stories

1. As an agent writing a hook, I want the development docs to say that Claude Code kills a hook's process tree when it exits, so that I do not start a window or server that dies with the hook.
2. As an agent writing a hook on Windows, I want a pointer to how the attention signal starts its window, so that I reuse a launch that survives.
3. As the user, I want any hook that starts a process tried once in a real session before its epic is resolved, so that a silent hook is found by the agent, not by me.
4. As the reviewer, I want a rule that names this check, so that I ask for the real-session trial when a hook starts a process.
5. As a coordinating agent, I want one command that sets every map's status cells from the spec and ticket files, so that a map conflict needs no hand-editing of status cells.
6. As a coordinating agent, I want the same command to rebuild the Open follow-ups table from the open tickets in resolved epics, so that this table never conflicts either.
7. As a coordinating agent, I want the workflow to say how to resolve a map conflict (keep both sides' rows, then sync), so that every session resolves it the same way.
8. As an agent, I want `status:check` to name the sync command when a map disagrees with its files, so that the fix is one command.
9. As an agent, I want the sync to report what it changed, so that I can see it did not drop anything.
10. As an agent running the full check, I want a second full run on the machine to wait for the first, so that neither fails tests under load.
11. As an agent whose check waits, I want a line naming the worktree it waits for, so that I know why it has not started.
12. As an agent, I want a lock left by a run that died to be taken over, so that one crash does not block every later check.
13. As an agent, I want the quick level and named fast checks to skip the lock, so that only the load-heavy runs queue.
14. As a coordinating agent, I want the workflow to say I stay in the main folder and reach worktrees through `git -C` and subshells, so that my commands do not run in the wrong checkout.
15. As a coordinating agent, I want implementers to stop every background command they start before reporting, so that I do not have to find and stop them.
16. As a coordinating agent, I want one `worktree:clean` call to remove the worktree and its merged branch, so that I do not finish the cleanup by hand.
17. As an agent moving or removing a doc, I want the quick check to name every link I broke, so that I do not write my own checker.
18. As a coordinating agent, I want a subagent to report only when it is done, so that I spend no turns on empty reports.
19. As an agent, I want browser tests that pass however the page moves while loading, so that a full check fails only for a real problem.
20. As a reviewer, I want to know how to write a delete that the safety check accepts, so that my cleanup is not refused.
21. As an agent on a docs-only ticket, I want to finish with the quick check, so that a few lines of text do not cost a run of every test.
22. As the user, I want every disabled lint rule named, so that no file silently escapes the project's rules.

## Implementation Decisions

- 01: The Agent shells section of the development docs gains a paragraph on hook processes: Claude Code kills every process a hook started when the hook exits, including detached ones; on Windows, start a process that must outlive the hook through WMI as `scripts/attention-signal.mjs` does. The checks in [Reviewer](../../conventions/reviewer.md) gain: a hook that starts a process is tried once in a real session, and the trial is recorded in the ticket's answer.
- 02: `scripts/epic-status.mjs` gains an exported sync function, and `npm run status -- --sync` calls it. It sets the status cell of each row in `docs/epics/map.md` and each epic map from the linked file's `Status:` line, and rebuilds the Open follow-ups table from every open ticket in a resolved epic, in epic and ticket order. It prints one line per changed cell or row and leaves rows it cannot match to a file in place, naming them. `findMismatches`' failure message names `npm run status -- --sync`. [Coordinator](../../conventions/coordinator.md) says: on a conflict in a map file, keep the rows from both sides once each, then run the sync.
- 03: The check runner takes a lock file in the git common directory for any run that includes the `test` check (the full level, or `test` named). The lock records the process id and the worktree path. A run that finds a live lock prints one line naming that worktree and waits, checking every few seconds; a lock whose process no longer runs is taken over. The lock is removed when the run ends, also on failure or interrupt. Other runs ignore it.
- 04: [Coordinator](../../conventions/coordinator.md)'s Worktrees section says the coordinating agent keeps its shell in the main folder: `git -C <path>` for git, and `( cd <path> && … )` for other commands in a worktree.
- 05: [Implementer](../../conventions/implementer.md)'s step "Stop every process you started (demo, dev server)" becomes "every process and background command you started".
- 06: `npm run worktree:clean` stops the demo in the worktree's `.scratch/demo.json` record with its child processes, retries a removal that fails with EPERM or EBUSY for longer than today, and names the processes found when it still fails. A rerun finishes a removal that stopped halfway, including the merged branch. It does not read other processes' working folders with native calls.
- 07: `npm run links:check`, a script like `scripts/windowshide-check.mjs`, checks relative links and anchors in tracked Markdown files, without network requests. It joins the quick level and CI. The dead links are repaired in the same ticket, in resolved epics too.
- 08: [Implementer](../../conventions/implementer.md) says to run the full check in the foreground with a 10-minute timeout. It waits for 03, because a queued check can outlast that timeout.
- 09: Compared positions are read in one `evaluate`. The rule goes into the testing rules, not into lint, because whether two reads are compared is a judgement.
- 10: The pointer to the safe-delete rule moves from the implementer conventions to [Always](../../conventions/always.md); the rule and its reason stay in the development docs.
- 11: A ticket whose whole diff is Markdown ends with the quick check. The full check before the merge into `main` stays. It waits for 07, which makes the quick check cover links, and for 08, which edits the same step.
- 12: A fast check of its own, outside Oxlint, refuses disable comments without rule names, because a bare one switches off any lint rule that would report it.
- The rules of 01, 02, 04, 05, 08, 10 and 11 go into the file of the agent they are for, since [34/02](../34-retro-findings-one-check-and-agent-conventions/issues/02-split-the-conventions-by-agent.md) split the conventions by agent.

## Testing Decisions

- A good test here checks what a command decides and prints through exported functions, not how it is built.
- 02 is tested through the sync function with a fixture epic tree, as the existing status tests do: a stale status cell is fixed, a missing follow-up row is added, a resolved follow-up's row is removed, and an unmatched row is kept and named.
- 03 is tested through the check runner's exported functions with a lock directory in the test's temp folder: a live lock makes a run wait and print the worktree, a stale lock is taken over, a run without `test` ignores the lock, and the lock is removed after a failing run.
- 01, 04, 05, 08, 10 and 11 change docs only and need no tests.
- 06 is tested with fixtures, as the existing worktree tests do, and tried by hand on a worktree with a running demo.
- 07 and 12 are tested through exported functions with fixtures, as the windowsHide check is.
- 09 changes tests; each changed file passes on its own and in the full check.

## Out of Scope

- A git merge driver for map files: it needs per-clone git config, and the sync gives the same result by hand.
- Running the full check's test files in parallel, which is [epic 29](../29-faster-full-check/spec.md).
- Reading another Windows process's working folder.

## Further Notes

- Written from the retro on 2026-12-26. Its sixth finding, that 25/11 and 26/07 fix the same EPERM failure, was handled by adding 25/11's retry to 26/07 and resolving 25/11 at triage.
- The retro of epics 29 and 30 moved 26/07, with that retry, here as 06, because the failure slows every epic.
- The retro of epic 34 added 07 to 12 on 2026-12-26, with the user's approval, including the docs-only exception in 11.
- Runs after [epic 34](../34-retro-findings-one-check-and-agent-conventions/spec.md), which removes the normal check level and splits the workflow conventions by agent.

## Comments

### Review fixes, 2026-12-26

- **`worktree:clean`** recognizes the recorded demo by its process: it runs `demo-mode.mjs` and started before the record was last written. Whatever got the same process id later started after that, so a demo of another folder is told apart too. The demo's URL is no longer asked, so a slow demo is stopped like any other. A record is kept while a process has its id, and a demo that cannot be stopped keeps its worktree. `npm run demo` and `npm run shot` use the same test.
- **`worktree:clean`** keeps a folder that Git does not list and names what it holds, unless an earlier run left it behind or `--discard` is given.
- **`links:check`** follows block quotes and list items, so a fence ends with the one it is in. A link must name a file that Git tracks or would add, so one to an ignored file fails locally as in CI.
- **`status -- --sync` and `status:check`** share one table test and name a table whose Status is not the last column. New follow-up rows fit the table's columns, and a second follow-ups table left by a conflict is merged into the first, or named when its columns differ.
- **The check queue** names each next run it waits for, also one in the same worktree.
- **[Implementer](../../conventions/implementer.md)** says to run the full check as a command of its own and to stop a check with its whole process tree.

Tried on Windows on two scratch worktrees: a record with the process id of another worktree's demo left that demo running, and a demo whose server was suspended was stopped and its worktree removed in one call.
