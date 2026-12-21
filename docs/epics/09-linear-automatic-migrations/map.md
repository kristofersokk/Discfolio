# 09: Linear automatic migrations — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- Startup migration (03) does not depend on the squash and can run alongside
  01 and 02; it must work with whatever migrations exist.
- The demo-data seed command (04) was added at the user's request after
  planning. It reuses 03's startup migration path, so it waits for 03.
- [01](./issues/01-remove-the-edition-first-collection-reset.md#answer): the
  reset script, npm script, document and test are deleted, and the database
  docs no longer mention the reset.
- [03](./issues/03-apply-pending-migrations-on-startup-with-a-backup.md#answer):
  `src/db/startup-migration.ts` exports `applyPendingMigrations` and the
  launcher wrapper `migrateDatabaseOnStartup`; dev, start and Docker call the
  wrapper. Backups use `VACUUM INTO`. `npm start` now pins
  `DISCFOLIO_CONFIG_DIR`, because the standalone server changes directory.
  Follow-ups 05 and 06 need triage.
- [04](./issues/04-seed-a-database-with-demo-data.md#answer):
  `npm run db:seed-with-demo-data` calls `seedDemoDatabase` from
  `src/demo-mode/seed.ts`, which demo mode also uses. It refuses before
  migrating when saved Albums, Copies or Wishlist selections exist, then
  migrates through `applyPendingMigrations` and inserts the demo collection.
- [05](./issues/05-update-the-claude-local-dev-note.md#answer) and [06](./issues/06-decide-on-the-compose-migrate-service.md#answer): the user approved the `CLAUDE.md` local-dev update and removing the Compose `migrate` service, now that every start migrates with a backup.

## Issue order

| Ticket                                                                                                                     | Blocked by | Status   |
| -------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Remove the Edition-first collection reset](./issues/01-remove-the-edition-first-collection-reset.md)                  | None       | resolved |
| [02: Squash migrations into one baseline](./issues/02-squash-migrations-into-one-baseline.md)                              | 01         | claimed  |
| [03: Apply pending migrations on startup, with a backup](./issues/03-apply-pending-migrations-on-startup-with-a-backup.md) | None       | resolved |
| [04: Seed a database with demo data](./issues/04-seed-a-database-with-demo-data.md)                                        | 03         | resolved |
| [05: Update the local development note in CLAUDE.md](./issues/05-update-the-claude-local-dev-note.md)                      | None       | resolved |
| [06: Decide whether to keep the Compose `migrate` service](./issues/06-decide-on-the-compose-migrate-service.md)           | None       | resolved |
