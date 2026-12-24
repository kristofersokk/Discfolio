# 16: Retro findings: checks, guardrails and design rounds

Status: ready-for-agent

## Problem Statement

The retro after epics 14 and 15 (2026-12-24) found eight gaps. Full check
runs fail late on quick checks. Nothing enforces `windowsHide` or keeps the
main folder on `main`. One browser test fails at random. Design rounds restyle
shared components, grow long in one agent, and keep their screenshot steps in
gitignored scratch files. Old demo temp folders pile up.

## Solution

Turn each mechanical finding into a check, hook or command, and each judgement
call into a conventions line, one ticket per finding.

## User Stories

1. As a developer, I want `npm run check` to run the fast checks first and stop before the slow ones when one fails, so that a lint error costs seconds.
2. As a developer, I want `npm run check` to fail when a script or test starts a child process without `windowsHide: true`, so that no console windows open.
3. As the user, I want agents blocked from switching branches in the main folder, so that my dev or demo server keeps running on `main`.
4. As a developer, I want the `releases-loading` browser test to pass every run, so that failures mean something.
5. As the user, I want design rounds to keep shared components in their existing look, so that I only see the changes I asked for.
6. As the user, I want long design rounds handed to a fresh agent, so that they stay within usage limits.
7. As a developer, I want named screenshot recipes in the repo, so that each design round reuses the steps that open a view.
8. As a developer, I want old demo temp folders removed, so that they do not pile up.
9. As a developer, I want `npm run shot` to return after its screenshots even when it had to start the demo, so that agents do not wait on a hung command.
10. As the user, I want screenshots without the Next.js dev indicator, so that it does not cover the UI being reviewed.

## Implementation Decisions

- The `windowsHide` check is a script run by `npm run check`, like the status
  check, and lands together with the fixes in 14/05.
- The branch guard is a Claude Code PreToolUse hook in `.claude/settings.json`.

## Testing Decisions

- The check-order logic, the `windowsHide` check, the recipe loading and the
  temp-folder cleanup are tested as modules against fixtures.

## Out of Scope

- New CI jobs.

## Further Notes

The findings come from the retro run on 2026-12-24.

Tickets 09 and 10 come from the UI walkthrough on 2026-12-25 (findings F22 and F23), added by the grilling session that day.
