@AGENTS.md

## Claude Code notes

- Project docs live in `docs/` (start with `docs/conventions.md`, `docs/glossary.md`, `docs/development.md`). Follow them; use glossary terms in code.
- Never read, open, or print `.env` files (also denied in `.claude/settings.json`).
- Checks before finishing work: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`; run `npm run build` for build-affecting changes. `npm run format` / `npm run lint:fix` fix most issues.
- Local dev: `npm run dev` (http://localhost:47183) creates and migrates the database on first start. `npm run demo` starts a fixture-data preview with a temporary database.
- Epics (specs, maps, issues) are local Markdown under `docs/epics/` (see `docs/agents/issue-tracker.md`). `.scratch/` is gitignored temp space for tests.
