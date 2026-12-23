# 14: Agent workflow and checks

Status: ready-for-agent

## Problem Statement

Two retros (after epics 11 and 12) found gaps in how agents work in this repo.
The review rule appears twice and the two versions disagree. Epic and ticket
statuses drift apart across the issue, epic map, spec and main map. Every
design round writes its own screenshot script, and the demo server has to be
found and stopped by hand. Review fixes that change the look skip the design
round. Browser tests depend on how icons are drawn. The full check run takes
longer than an agent's 10-minute command limit.

## Solution

Fix each finding where it belongs: a deterministic check or command when the
problem is mechanical, a line in the conventions when it is a judgement call.
Record that retro findings become tickets, so they are tracked and visible to
every developer.

## User Stories

1. As a developer, I want one review rule, so that agents do not follow two that disagree.
2. As a developer, I want `npm run check` to fail when an epic's or ticket's status disagrees between its issue, epic map, spec and the main map, so that statuses never drift.
3. As a developer, I want `npm run status -- 12/03 resolved` to update every place a status is written, so that resolving work is one command.
4. As a developer, I want `npm run demo` to record its URL and process ID and to stop with `npm run demo -- --stop`, so that agents do not hunt for it.
5. As a developer, I want `npm run shot` to take outlined, cropped screenshots at several widths, reusing a running demo, so that design rounds do not need a new script each time.
6. As a developer, I want browser tests to find elements through roles, names or `data-slot` hooks, so that redrawing an icon does not break unrelated tests.
7. As a developer, I want the conventions to say how tickets are tested, when review fixes need a design round, how to run the long checks, and how to prototype small visual changes, so that agents make the same choices every time.

## Implementation Decisions

- The conventions keep the single review rule: one combined Standards and Spec
  reviewer per epic. `docs/agents/issue-tracker.md` points to it instead of
  asking for a review per ticket.
- The status check and `npm run status` read and write the `Status` lines and
  map tables in their current Markdown format; no new metadata format.
- `npm run demo` writes `.scratch/demo.json` with its URL and process ID and
  removes it when it stops.
- The icon components expose `data-slot="collection-icon"` and `data-filled`.

## Testing Decisions

- The status check and `npm run status` are tested as modules against small
  fixture folders.
- `npm run shot` and the demo record are checked by running them once against
  the demo; their output is not unit tested beyond argument parsing.

## Out of Scope

- New CI jobs.
- Changes to the retro skill itself.

## Further Notes

The findings come from the retros run on 2026-12-23. From now on, retro
findings become tickets in the tracker (see the conventions).
