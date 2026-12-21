# 05: Update the local development note in CLAUDE.md

**Type:** follow-up

**What to investigate:** `CLAUDE.md` still says "Local dev:
`npm run db:migration:up`, then `npm run dev`". Since ticket 03,
`npm run dev` creates and migrates the database itself, so the first step is no
longer needed. The implementing agent left `CLAUDE.md` unchanged because agent
instruction files need the user's approval.

**Blocked by:** None.

**Status:** resolved

## Findings to triage

- Suggested wording: "Local dev: `npm run dev` (http://localhost:47183)
  creates and migrates the database on first start."

## Answer

The user approved the change. `CLAUDE.md` now says `npm run dev` creates and migrates the database on first start, with no separate `db:migration:up` step.
