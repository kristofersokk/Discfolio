# 04: Seed a database with demo data

**Type:** implementation

**What to build:** `npm run db:seed-with-demo-data` fills an empty database in the configured directory with the same demo collection that `npm run demo` uses. It creates the database if needed and applies migrations through the same code path as startup, then runs the existing demo seed. It refuses to touch a database that already holds collection data.

**Blocked by:** 03: Apply pending migrations on startup, with a backup.

**Status:** ready-for-agent

- [ ] Add a `db:seed-with-demo-data` npm script and its script. It resolves the configuration directory the same way the app does (`DISCFOLIO_CONFIG_DIR`, else `./.data`).
- [ ] Create and migrate the database through the startup migration path from 03, so a missing database file is created and pending migrations are applied first.
- [ ] Refuse with a clear message and a non-zero exit when the database already contains collection data, such as saved Albums, Copies or Wishlist selections, and leave it unchanged.
- [ ] Reuse the demo seed that `npm run demo` uses, so there is one definition of the demo collection; demo mode keeps seeding its fresh temporary database the same way.
- [ ] Tests run the real script against a temporary configuration directory: a missing database is created, migrated and seeded with the demo collection; an empty migrated database is seeded; a database with collection data is refused and left unchanged.
- [ ] Development docs describe the command, that it needs an empty database, and that `npm run db:destroy` empties one first.
