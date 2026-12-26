---
name: deliver-epic
description: Turn the current conversation into specs and tickets, then implement them (plan-epic, then implement-spec).
disable-model-invocation: true
---

Chains `/plan-epic` with the Matt Pocock `implement-spec` skill. Both are
user-invoked only, so read their files and follow them rather than calling the
Skill tool: `plan-epic` is beside this skill, and `implement-spec` is in the
installed plugin at
`~/.claude/plugins/cache/claude-plugins-official/mattpocock-skills/<version>/skills/engineering/implement-spec/SKILL.md`
(highest installed version). Where a skill and the project docs differ, the
project docs win: [conventions](../../../docs/conventions.md) (above all [workflow](../../../docs/conventions/workflow.md)) and the
[issue tracker workflow](../../../docs/agents/issue-tracker.md).

## Steps

1. **Plan.** Follow [`plan-epic`](../plan-epic/SKILL.md). Done when its report
   is written.
2. **Commit** the new specs, tickets and maps on the current branch, so that
   integration branches and worktrees contain them.
3. **Implement.** Follow `implement-spec` for each epic from step 1, one epic
   at a time in epic-map order, claiming and resolving each as the issue
   tracker workflow describes. Start an epic only when every blocker is
   `resolved`. Visual design changes go through rounds with the user, per the
   conventions: implementer subagents build the candidates, and you show them
   to the user and pass the feedback back. Done when every epic from step 1 is
   `resolved` with every check that the conventions list passing locally, or
   when an epic is blocked, `needs-info` or `ready-for-human`.
4. **Report** the resolved epics, where work stopped and why, and any
   follow-up issues left `needs-triage`.
