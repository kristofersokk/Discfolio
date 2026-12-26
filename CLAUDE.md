@AGENTS.md

## Claude Code notes

- Project docs live in `docs/` (start with `docs/conventions.md`, `docs/glossary.md`, `docs/development.md`). Follow them; use glossary terms in code.
- Never read, open, or print `.env` files (also denied in `.claude/settings.json`).
- Checks before finishing work: `npm run check` runs all eight (the six CI checks, the status check and the windowsHide check) with the fast ones first, skipping the slow ones when a fast one fails, with output in log files and prints only failures; `npm run check -- lint test` runs some. **ALWAYS run `npm run check` in the background**: the tests take about 17 minutes. `npm run format` / `npm run lint:fix` fix most issues.
- **NEVER run Prettier.** Oxfmt is the only formatter: `npm run format`, `npm run format:check` or `npx oxfmt <files>`.
- Local dev: `npm run dev` (http://localhost:47183) creates and migrates the database on first start. `npm run demo` starts a fixture-data preview with a temporary database.
- Epics (specs, maps, issues) are local Markdown under `docs/epics/` (see `docs/agents/issue-tracker.md`). `.scratch/` is gitignored temp space for tests.
