# 06: Decide whether to keep the Compose `migrate` service

**Type:** follow-up

**What to investigate:** Since ticket 03, the Docker image applies pending
migrations on startup and backs up an existing database first. The optional
`migrate` service in `docker-compose.yml` still runs
`npm run db:migration:up` from the build stage, which applies migrations
without a backup. Decide whether to remove it, keep it as is, or make it run
the startup migration path (`src/db/startup-migration.ts`).

**Blocked by:** None.

**Status:** resolved

## Findings to triage

- `docs/deployment.md` now says the service migrates without a backup.
- Keeping `db:migration:up` itself is required by the spec; only the Compose
  service is in question.

## Answer

The user chose to remove the service. The app container applies pending migrations on startup with a backup, so the optional `migrate` service was redundant and skipped the backup. It is removed from `docker-compose.yml`, along with its paragraph in `docs/deployment.md`. `npm run db:migration:up` itself stays, as the spec requires.
