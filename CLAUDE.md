@AGENTS.md

@docs/conventions/always.md

## Claude Code notes

- Project docs live in `docs/` (setup and commands in `docs/development.md`); use glossary terms (`docs/glossary.md`) in code. Before starting, read the conventions file of your role, and the shared ones your work touches:
    - coordinator, running epics (claims, subagents, merges, design rounds): `docs/conventions/coordinator.md`;
    - implementer, building a ticket, a review fix or a prototype: `docs/conventions/implementer.md`;
    - reviewer, reviewing an epic: `docs/conventions/reviewer.md`;
    - planner, writing or triaging epics and tickets, or running a retro: `docs/conventions/planner.md`;
    - writing or changing code, tests, migrations or MusicBrainz calls: `docs/conventions/code.md`;
    - UI or design work, including design rounds: `docs/conventions/ui.md`.
- Local dev: `npm run dev` (http://localhost:47183) creates and migrates the database on first start. `npm run demo` starts a fixture-data preview with a temporary database.
- Epics (specs, maps, issues) are local Markdown under `docs/epics/` (see `docs/agents/issue-tracker.md`). `.scratch/` is gitignored temp space for tests.
