---
name: implement-epic
description: Implement planned epics from docs/epics, several at a time when their blockers allow it.
argument-hint: '[epic numbers | all] [one at a time]'
disable-model-invocation: true
---

Runs the Matt Pocock `implement-spec` skill on epics that already have a spec
and tickets. That skill is user-invoked only, so read its file and follow it
rather than calling the Skill tool:
`~/.claude/plugins/cache/claude-plugins-official/mattpocock-skills/<version>/skills/engineering/implement-spec/SKILL.md`
(highest installed version). Where it and the project docs differ, the project
docs win: [coordinator](../../../docs/conventions/coordinator.md) and the
[issue tracker workflow](../../../docs/agents/issue-tracker.md). Read both
before step 1.

## Which epics

- **Numbers** (`28 29 30`): those epics.
- **No argument**: every epic that is ready at the start.
- **`all`**: every epic in the epic map, until none is ready.

An epic is **ready** when it is `ready-for-agent` and every blocker is
`resolved`. Ready epics run at the same time, as
[Several epics at a time](../../../docs/conventions/coordinator.md#several-epics-at-a-time)
describes, unless the user says otherwise.

## Steps

1. **Select** the epics from `docs/epics/map.md`. Tell the user which start
   now, which wait and for what, and ask about alert mode. Done when every
   selected epic is ready, waiting on another selected epic, or reported as
   unable to run.
2. **Claim** each epic as it starts, and commit the claim to `main` before
   making its integration branch, so that no other session starts it.
3. **Implement** each epic with `implement-spec`. Tell each subagent to read
   its role's file first: [implementer](../../../docs/conventions/implementer.md)
   for a ticket, a review fix or a prototype, and
   [reviewer](../../../docs/conventions/reviewer.md) for the epic's review.
   Leave out of the prompt what that file says. Visual design changes go
   through rounds with the user: implementer subagents build the candidates,
   and you show them and pass the feedback back. Done when every ticket is
   `resolved` and the epic's review findings are fixed or recorded.
4. **Land** the epic: run the full check on its integration branch, resolve
   the epic there, merge it into `main` and clean its worktrees. Done when
   `main` contains the epic as `resolved`.
5. **Repeat** from step 2 for each selected epic that has become ready. Done
   when every selected epic is `resolved`, or is blocked, `needs-info` or
   `ready-for-human`. One stopped epic does not stop the others.
6. **Report** the resolved epics, where work stopped and why, and any
   follow-up issues left `needs-triage`. Ask the user to run
   `/mattpocock-skills:retro`, then `/cleanup`.
