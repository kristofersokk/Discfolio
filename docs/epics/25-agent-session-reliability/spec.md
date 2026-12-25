# 25: Agent session reliability

Status: ready-for-agent

## Problem Statement

The retro after epic 16 (2026-12-25) found five gaps in how agent sessions run. Alert mode was on, yet no signal showed all session: the coordinating agent moved its working directory into a worktree, the hook then ran from that worktree's copy and found no alert-mode flag, and the hook keeps no log to show this. An agent's demo outlived the agent, so it showed "Waiting" until the user noticed, and every `git worktree remove` failed with "Invalid argument". `status:check` passed while a needs-triage ticket had no Open follow-ups row. The branch guard was built for Git Bash alone; the review found that Git Bash `/c/...` paths and the PowerShell tool slipped past it. No test feeds a hook the input Claude Code really sends.

## Solution

Keep the alert-mode flag where every worktree sees it and log each hook run. Add one command that stops a worktree's processes and removes it. Make `status:check` require follow-up rows. Document the two agent shells, and test hooks against recorded real input.

## User Stories

1. As the user, I want alerts to fire while the coordinating agent works with worktrees, so that I am told when I am needed.
2. As a developer, I want a log line for each hook run, so that a missing alert can be traced.
3. As the user, I want finished agents to leave no processes or worktrees behind, so that nothing shows "Waiting" and nothing holds a port.
4. As a developer, I want `status:check` to fail when a follow-up row is missing, so that open follow-ups stay listed.
5. As a developer, I want to know which shells agents run, so that scripts handle both path forms.
6. As a developer, I want hooks tested against real hook input, so that a wrong field name fails a test.

## Implementation Decisions

- The flag and the log live in the repository's shared git folder (`git rev-parse --git-common-dir`), which every worktree resolves to the same place.
- The cleanup command is `npm run worktree:clean -- <name>`.

## Testing Decisions

- Flag location, log writing, the process matching of the cleanup command and the follow-up rule are tested as modules against fixtures.

## Out of Scope

- Changing what the signal window looks like.

## Further Notes

The findings come from the retro run on 2026-12-25, after epic 16.
