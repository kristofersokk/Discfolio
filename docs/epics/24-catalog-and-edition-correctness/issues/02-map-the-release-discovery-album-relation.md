# 02: Map the Release discovery Album relation

**Type:** implementation

**What to build:** The fix for [09/08](../../09-linear-automatic-migrations/issues/08-release-discovery-entity-omits-its-foreign-key.md). `ReleaseDiscoveryEntity` maps its Album as a relation, with `on update cascade on delete cascade`, so the entities describe the baseline's foreign key and `tests/baseline-migration.test.ts` drops its exception.

**Blocked by:** 01

**Status:** resolved

- [x] The baseline migration test has no foreign-key exception.
- [x] Deleting an Album still deletes its Release discovery row.

## Answer

`ReleaseDiscoveryEntity` maps `album` as a one-to-one primary key with cascading update and delete, like `ReleaseMoveEntity`; the baseline did not change. `npm run db:migration:create` on a fresh temporary database reports no changes.

Seen failing in `tests/baseline-migration.test.ts` before the change: "the baseline migration builds the schema the entities describe" (the entities had no `release_discovery` foreign key) and "an unchanged database needs no new migration", now asserting both directions (`down` rebuilt `release_discovery`). `tests/collection-model.test.ts` now also checks that deleting an Album deletes its Release discovery row; the baseline already did that, so this check passed from the start.
