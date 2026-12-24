# 01: Name the table checks on the entities

**Type:** implementation

**What to build:** The fix for [09/07](../../09-linear-automatic-migrations/issues/07-generator-misreads-table-level-checks.md). Name the table-level checks (`constraint … check (…)`) in the baseline, declare them on the entities, which MikroORM reads correctly, and drop the generator's `TABLE_CHECKS` workaround. Resolve 09/07 with this ticket.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] After `npm run db:migration:up`, `npm run db:migration:create` proposes no changes.
- [ ] `TABLE_CHECKS` is gone and table rebuilds keep the checks.
- [ ] 09/07 is resolved.
