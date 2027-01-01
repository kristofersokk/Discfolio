# Development conventions

These conventions apply to new and changed code. They describe the checks we
expect contributors to perform, not checks that are all automated today.
Each kind of agent has one file with the rules it needs, beside the hard rules
for every session. A rule is written in one file, and the others link to it.

- [Always](conventions/always.md): hard rules for every session, imported
  into CLAUDE.md. Formatting with Oxfmt, the check levels, worktrees, commit
  subjects, secrets, status messages, handing epics to `/plan-epic` or `/deliver-epic`,
  reading the ideas file before grilling, and alert mode.
- [Coordinator](conventions/coordinator.md): read before running epics.
  Claims, several epics at a time, subagents and their models, worktrees,
  design rounds, the review, landing an epic, retros and alert mode.
- [Implementer](conventions/implementer.md): read before building a ticket, a
  review fix or a prototype. The steps from the base branch to the report, when
  to run `check:quick` and the full `check`, and dependencies.
- [Reviewer](conventions/reviewer.md): read before reviewing an epic. What a
  review covers, and the rules that only a review enforces.
- [Planner](conventions/planner.md): read before writing or triaging epics and
  tickets. Which skill to use, specs and tickets, the ideas file, and retro
  findings.

Two files hold shared rules by subject:

- [Code](conventions/code.md): read before writing or changing code.
  TypeScript and Next.js, Node.js modules and scripts, linting, testing and app tests, database,
  MusicBrainz.
- [UI](conventions/ui.md): read before UI or design work. Responsive design,
  user flows and design rounds, theme and components, image analysis,
  accessibility.
