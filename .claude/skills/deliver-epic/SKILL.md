---
name: deliver-epic
description: Turn the current conversation into specs and tickets, then implement them (plan-epic, then implement-epic).
disable-model-invocation: true
---

Chains `/plan-epic` and `/implement-epic`. Both are user-invoked only, so read
their files beside this skill and follow them rather than calling the Skill
tool. Where a skill and the project docs differ, the
project docs win: [conventions](../../../docs/conventions.md) (above all [planner](../../../docs/conventions/planner.md) and [coordinator](../../../docs/conventions/coordinator.md)) and the
[issue tracker workflow](../../../docs/agents/issue-tracker.md).

## Steps

1. **Plan.** Follow [`plan-epic`](../plan-epic/SKILL.md). Done when its report
   is written.
2. **Commit** the new specs, tickets and maps, and the change to
   `docs/ideas.md`, on the current branch, so that integration
   branches and worktrees contain them.
3. **Implement.** Follow [`implement-epic`](../implement-epic/SKILL.md) for
   the epics from step 1, through its report.
