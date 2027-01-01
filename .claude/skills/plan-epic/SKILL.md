---
name: plan-epic
description: Turn the current conversation into specs and their tickets in docs/epics (to-spec, then to-tickets).
disable-model-invocation: true
---

Chains two Matt Pocock skills. They are user-invoked only, so read their files
and follow them rather than calling the Skill tool. They live in the installed
plugin at
`~/.claude/plugins/cache/claude-plugins-official/mattpocock-skills/<version>/skills/engineering/<name>/SKILL.md`;
use the highest installed version. Where a skill and the project docs differ,
the project docs win: [conventions](../../../docs/conventions.md) (above all [planner](../../../docs/conventions/planner.md)) and the
[issue tracker workflow](../../../docs/agents/issue-tracker.md).

## Steps

1. **Spec.** Follow `to-spec`. The work may become several specs, each in its
   own new epic directory, as the conventions allow. Done when every spec is
   published with `Status: ready-for-agent` and has a row in the epic map with
   its blockers.
2. **Tickets.** Follow `to-tickets` once for each spec from step 1. Publish
   tickets in the epic's `issues/` directory with the epic's `map.md`, as the
   issue tracker workflow places them. Decide the split and blocking edges
   yourself, as the conventions say. Done when every spec has tickets, every
   `Blocked by` names a real ticket, and every map lists all its tickets.
3. **Ideas.** Delete from `docs/ideas.md` what the new specs cover, as
   [Ideas](../../../docs/conventions/planner.md#ideas) says. Done when every
   idea left in the file holds something no spec covers.
4. **Report** each epic created, its ticket count and frontier, the ideas
   deleted, and any product decision a spec left open for the user.
