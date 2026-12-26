# 31: Retro findings: hook processes, map conflicts, check overlap and shells

Status: ready-for-agent

## Problem Statement

The retro of the session that ran epics 25, 17, 18 and 19 on 2026-12-26 found five gaps:

- **Hooks lose their child processes.** Claude Code kills a hook's whole process tree when the hook exits. The alert window was started as a detached child of the hook, so it never showed during epics 25 and 17, although the hook log showed it firing with a reason. 25/10 fixed it by starting the window through WMI, but no doc says why, and the unit test checks only the command it builds. The next hook that starts a process will repeat the mistake.
- **Map files conflict on almost every parallel merge.** Parallel ticket branches, epic branches and triage on `main` all edit the same status cells in the epic maps. The conflicts were resolved by hand three times in that session, and epic 19's merge into `main` took a long resolution. Epic 30's claim rule covers only the missing claim.
- **Two full checks at once fail sound tests.** With parallel tickets, several full checks ran together, and `artist-browser.app.test.ts` timed out under the load, then passed alone. Each false failure cost a diagnosis and a rerun. Epic 28 makes full checks rarer but still lets two overlap.
- **The coordinator's shell drifts into worktrees.** A bare `cd` in the Bash tool persists, so commands meant for the main folder ran in a worktree several times. Agent shells in the development docs covers command syntax, not this.
- **Agents leave background commands running.** The coordinator had to stop several background commands after their agents had reported. The rule names only the demos and dev servers implementers start.

## Solution

- The development docs say that a hook's processes die with it and how to start one that must outlive it, and the reviewer checks that such a hook was tried in a real session.
- `npm run status -- --sync` rebuilds every map's status cells and the Open follow-ups table from the spec and ticket `Status:` lines, so a map conflict is resolved by keeping both sides' rows and syncing.
- A run that includes the full `test` check waits for any other such run on the machine, saying which worktree it waits for.
- The workflow says the coordinator stays in the main folder, using `git -C` and subshells.
- The workflow says implementers stop every process and background command they start before reporting.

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
13. As an agent, I want the quick and normal levels and named fast checks to skip the lock, so that only the load-heavy runs queue.
14. As a coordinating agent, I want the workflow to say I stay in the main folder and reach worktrees through `git -C` and subshells, so that my commands do not run in the wrong checkout.
15. As a coordinating agent, I want implementers to stop every background command they start before reporting, so that I do not have to find and stop them.

## Implementation Decisions

- 01: The Agent shells section of the development docs gains a paragraph on hook processes: Claude Code kills every process a hook started when the hook exits, including detached ones; on Windows, start a process that must outlive the hook through WMI as `scripts/attention-signal.mjs` does. The reviewer rules in [Workflow](../../conventions/workflow.md) gain: a hook that starts a process is tried once in a real session, and the trial is recorded in the ticket's answer.
- 02: `scripts/epic-status.mjs` gains an exported sync function, and `npm run status -- --sync` calls it. It sets the status cell of each row in `docs/epics/map.md` and each epic map from the linked file's `Status:` line, and rebuilds the Open follow-ups table from every open ticket in a resolved epic, in epic and ticket order. It prints one line per changed cell or row and leaves rows it cannot match to a file in place, naming them. `findMismatches`' failure message names `npm run status -- --sync`. [Workflow](../../conventions/workflow.md) says: on a conflict in a map file, keep the rows from both sides once each, then run the sync.
- 03: The check runner takes a lock file in the git common directory for any run that includes the `test` check (the full level, or `test` named). The lock records the process id and the worktree path. A run that finds a live lock prints one line naming that worktree and waits, checking every few seconds; a lock whose process no longer runs is taken over. The lock is removed when the run ends, also on failure or interrupt. Other runs ignore it.
- 04: [Workflow](../../conventions/workflow.md)'s worktree part says the coordinating agent keeps its shell in the main folder: `git -C <path>` for git, and `( cd <path> && … )` for other commands in a worktree.
- 05: [Workflow](../../conventions/workflow.md)'s rule "Implementers stop every process they start (demo, dev server) before reporting" becomes "every process and background command they start".

## Testing Decisions

- A good test here checks what a command decides and prints through exported functions, not how it is built.
- 02 is tested through the sync function with a fixture epic tree, as the existing status tests do: a stale status cell is fixed, a missing follow-up row is added, a resolved follow-up's row is removed, and an unmatched row is kept and named.
- 03 is tested through the check runner's exported functions with a lock directory in the test's temp folder: a live lock makes a run wait and print the worktree, a stale lock is taken over, a run without `test` ignores the lock, and the lock is removed after a failing run.
- 01, 04 and 05 change docs only and need no tests.

## Out of Scope

- A git merge driver for map files: it needs per-clone git config, and the sync gives the same result by hand.
- Running the full check's test files in parallel, which is [epic 29](../29-faster-full-check/spec.md).
- Retrying worktree removal on EPERM, which moved into [26/07](../26-tooling-and-test-hardening/issues/07-stop-a-worktrees-demo-in-worktree-clean.md) at this triage.

## Further Notes

- Written from the retro on 2026-12-26. Its sixth finding, that 25/11 and 26/07 fix the same EPERM failure, was handled by adding 25/11's retry to 26/07 and resolving 25/11 at triage.
- Runs after [epic 30](../30-retro-findings-claims-and-check-hook/spec.md): 02 changes the status script that 30/01 changes, and 03 relies on epic 28's level names.
