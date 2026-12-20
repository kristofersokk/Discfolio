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
- [02](./issues/02-squash-migrations-into-one-baseline.md#answer): one
  baseline, `001-create-schema`, holds only `CREATE` statements;
  `tests/baseline-migration.test.ts` keeps it matching the entities. Change
  it in place until the first tagged release. Follow-ups 05 and 06 await
  triage.

## Issue order

| Ticket                                                                                                                     | Blocked by | Status          |
| -------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Remove the Edition-first collection reset](./issues/01-remove-the-edition-first-collection-reset.md)                  | None       | resolved        |
| [02: Squash migrations into one baseline](./issues/02-squash-migrations-into-one-baseline.md)                              | 01         | resolved        |
| [03: Apply pending migrations on startup, with a backup](./issues/03-apply-pending-migrations-on-startup-with-a-backup.md) | None       | claimed         |
| [04: Seed a database with demo data](./issues/04-seed-a-database-with-demo-data.md)                                        | 03         | ready-for-agent |
| [05: Migration generator misreads table-level CHECK constraints](./issues/05-generator-misreads-table-level-checks.md)     | None       | needs-triage    |
| [06: Release discovery entity omits its foreign key](./issues/06-release-discovery-entity-omits-its-foreign-key.md)        | None       | needs-triage    |
