# 04: Seed a database with demo data

**Type:** implementation

**What to build:** `npm run db:seed-with-demo-data` fills an empty database in the configured directory with the same demo collection that `npm run demo` uses. It creates the database if needed and applies migrations through the same code path as startup, then runs the existing demo seed. It refuses to touch a database that already holds collection data.

**Blocked by:** 03: Apply pending migrations on startup, with a backup.

**Status:** resolved

- [x] Add a `db:seed-with-demo-data` npm script and its script. It resolves the configuration directory the same way the app does (`DISCFOLIO_CONFIG_DIR`, else `./.data`).
- [x] Create and migrate the database through the startup migration path from 03, so a missing database file is created and pending migrations are applied first.
- [x] Refuse with a clear message and a non-zero exit when the database already contains collection data, such as saved Albums, Copies or Wishlist selections, and leave it unchanged.
- [x] Reuse the demo seed that `npm run demo` uses, so there is one definition of the demo collection; demo mode keeps seeding its fresh temporary database the same way.
- [x] Tests run the real script against a temporary configuration directory: a missing database is created, migrated and seeded with the demo collection; an empty migrated database is seeded; a database with collection data is refused and left unchanged.
- [x] Development docs describe the command, that it needs an empty database, and that `npm run db:destroy` empties one first.

## Answer

- `npm run db:seed-with-demo-data` runs
  [scripts/seed-with-demo-data.mjs](../../../../scripts/seed-with-demo-data.mjs).
  It resolves the configuration directory like the app
  (`DISCFOLIO_CONFIG_DIR`, else `./.data`), pins it to an absolute path,
  calls `seedDemoDatabase` and prints the database path and a summary (100
  Library Albums, 50 Wishlist Albums and 12 Releases). A refusal or a failed
  migration prints the reason (and any kept backup) and exits with status 1.
- [src/demo-mode/seed.ts](../../../../src/demo-mode/seed.ts) stays the one
  definition of the demo collection, used by both `npm run demo` and the new
  command. `seedDemoDatabase(configDirectory)` now:
    1. refuses with `DatabaseHoldsCollectionDataError` when the database file
       exists and any of `saved_albums`, `copies` or `wishlist_selections`
       has a row (only tables that exist are checked). The check runs before
       migrating, so a refused database is not touched at all, migrations and
       backups included;
    2. creates and migrates the database with 03's `applyPendingMigrations`
       instead of its own `migrator.up()`;
    3. inserts the demo rows as before, in one transaction, and returns the
       counts it added.
- Demo mode's fresh temporary database always passes the check, so it seeds
  as before.
- Tests: `tests/seed-with-demo-data.test.ts` runs the real script in a child
  process against a temporary configuration directory: a missing database is
  created, migrated and seeded; an empty migrated database is seeded; a
  database with a saved Album and Copy is refused (non-zero exit, message
  names the database and `npm run db:destroy`) and still lists only that
  Album. Seeded collections are read back through `GET /api/library` and
  `GET /api/wishlist`. The tests do not depend on migration names or counts.
- Docs: `docs/development.md` (Demo mode section).
- The demo inserts now run in one transaction, so a failing insert leaves no
  partly seeded database.
