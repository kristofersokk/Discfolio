# Development conventions

These conventions apply to new and changed code. They describe the checks we
expect contributors to perform, not checks that are all automated today.
They are split by when they are needed:

- [Always](conventions/always.md): hard rules for every session, imported
  into CLAUDE.md. Formatting with Oxfmt, the check levels and the full
  `npm run check` in the background, worktrees, secrets, status messages,
  handing epics to `/plan-epic` or `/deliver-epic`, and alert mode.
- [Workflow](conventions/workflow.md): read before running or planning an
  epic or ticket. Issue tracking, agent workflow and token use, when to run
  `check:quick`, `check:normal` and the full `check`, alert mode,
  Node.js and dependencies.
- [Code](conventions/code.md): read before writing or changing code.
  TypeScript and Next.js, linting, testing and app tests, database,
  MusicBrainz.
- [UI](conventions/ui.md): read before UI or design work. Responsive design,
  user flows and design rounds, theme and components, image analysis,
  accessibility.
