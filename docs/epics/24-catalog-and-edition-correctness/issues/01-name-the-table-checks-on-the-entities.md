# 01: Name the table checks on the entities

**Type:** implementation

**What to build:** The fix for [09/07](../../09-linear-automatic-migrations/issues/07-generator-misreads-table-level-checks.md). Name the table-level checks (`constraint … check (…)`) in the baseline, declare them on the entities, which MikroORM reads correctly, and drop the generator's `TABLE_CHECKS` workaround.

**Blocked by:** None

**Status:** resolved

- [x] After `npm run db:migration:up`, `npm run db:migration:create` proposes no changes.
- [x] `TABLE_CHECKS` is gone and table rebuilds keep the checks.

## Answer

The five table checks have names in the baseline and are declared under
`checks` on `EditionEntity`, `CopyEntity` and `WishlistSelectionEntity`.
`TABLE_CHECKS` and the code that patched it into rebuilds are gone.

Naming alone was not enough. MikroORM reads a table's constraints only after
the first `constraint` that follows its comma on the same line, and cuts a
check at a comma followed by a space. The baseline and the entities are written
in that form, and [the database guide](../../../database.md#creating-and-applying-migrations)
says so.

Run with the real commands on a temporary database, `db:migration:up` and then
`db:migration:create` reported "No changes required". The Release discovery
relation still shows in the `down` half of the comparison, which does not
create a migration; 02 removes it, and can then make the new test compare
`down` too.

Seen failing first, in `tests/baseline-migration.test.ts`: "an unchanged
database needs no new migration" (it proposed rebuilding `editions`, `copies`
and `wishlist_selections`), and "the baseline migration builds the schema the
entities describe" (the baseline had unnamed checks, the entities none).
"generated table rebuilds preserve edition and format constraints" now forces
its rebuilds with a looser baseline, since an extra column no longer causes one,
and checks that nothing is left to migrate after them.
