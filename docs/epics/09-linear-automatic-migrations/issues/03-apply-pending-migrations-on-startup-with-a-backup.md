# 03: Apply pending migrations on startup, with a backup

**Type:** implementation

**What to build:** `npm run dev`, `npm start` and the Docker image all apply pending migrations before the server starts, through the same code path. A fresh configuration directory gets a created and fully migrated database. When an existing database has pending migrations, a consistent timestamped SQLite backup is made beside it first and its path is printed. A failing migration stops startup with a non-zero exit, names the migration and keeps the backup.

**Blocked by:** None (can start immediately). Epic 08 must be resolved first.

**Status:** resolved

- [x] The server launcher used by `npm run dev` and `npm start` opens the configured database and applies pending migrations before Next.js starts; Docker uses the same path.
- [x] Backup only when the database file exists and at least one migration is pending, named with the database's name and a timestamp, made with SQLite's consistent backup; print its path; never prune.
- [x] On failure, print the failing migration and the error, exit non-zero and leave the backup.
- [x] `db:migration:up` stays available.
- [x] Tests start the real launcher or migrator against a temporary configuration directory: fresh directory creates and migrates with no backup; a pending migration makes exactly one backup and migrates; nothing pending makes no backup; a failing migration exits non-zero.
- [x] Development and database docs: first start creates and migrates the database; the separate "apply migrations before dev" step is gone.

## Answer

- [src/db/startup-migration.ts](../../../../src/db/startup-migration.ts) is
  the single startup migration path:
    - `applyPendingMigrations({ configDirectory?, migrations? })` opens (and
      creates) the database in the configuration directory, backs it up when
      the file existed and at least one migration is pending, then applies
      pending migrations. It returns `{ applied, backupPath }`, or throws
      `MigrationFailedError` with `migration` (the failing migration's name)
      and `backupPath`. `migrations` overrides the configured migration
      options, for tests.
    - `migrateDatabaseOnStartup(options?)` wraps it for launchers: prints the
      backup path and the number applied, or prints the failing migration, the
      error and the kept backup, and exits with status 1.
    - Ticket 04's `db:seed-with-demo-data` script can call either function.
- Backups use SQLite's `VACUUM INTO` through the ORM connection, beside the
  database, named `discfolio-backup-<UTC timestamp>.sqlite` (for example
  `discfolio-backup-20261221T103000123Z.sqlite`). They are never pruned.
- `scripts/run-server.mjs` (`npm run dev`, `npm start`) and
  `scripts/start-standalone.mjs` (Docker) both call
  `migrateDatabaseOnStartup()` before the server starts. The Dockerfile
  already copied `src/db`, so it is unchanged.
- Review fix: Next's standalone `server.js` changes its working directory to
  `.next/standalone`, so `npm start` used to open
  `.next/standalone/.data/discfolio.sqlite`. `run-server.mjs` now pins
  `DISCFOLIO_CONFIG_DIR` to an absolute path (default `./.data`) before
  migrating, so the migrator and the server use the same database.
- `db:migration:up` stays. The Compose `migrate` service still uses it,
  without a backup; whether to keep it is follow-up
  [06](./06-decide-on-the-compose-migrate-service.md).
- `CLAUDE.md` still tells agents to run `db:migration:up` before `dev`;
  follow-up [05](./05-update-the-claude-local-dev-note.md).
- Tests: `tests/startup-migration.test.ts` covers a fresh directory (created,
  fully migrated, no backup), a pending migration (exactly one consistent
  backup holding the old schema, then migrated), nothing pending (no backup),
  and a failing migration run in a child process (non-zero exit, names the
  migration and error, keeps and prints the backup, server code not reached).
  `npm run test:standalone` covers the Docker launcher on a fresh directory.
- Docs: `docs/development.md`, `docs/database.md` (new "Applying migrations
  on startup" section), `docs/deployment.md`, `docs/conventions.md` and
  `docs/architecture.md`.
