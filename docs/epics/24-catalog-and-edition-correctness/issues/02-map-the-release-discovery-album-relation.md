# 02: Map the Release discovery Album relation

**Type:** implementation

**What to build:** The fix for [09/08](../../09-linear-automatic-migrations/issues/08-release-discovery-entity-omits-its-foreign-key.md). `ReleaseDiscoveryEntity` maps its Album as a relation, with `on update cascade on delete cascade`, so the entities describe the baseline's foreign key and `tests/baseline-migration.test.ts` drops its exception. Resolve 09/08 with this ticket.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The baseline migration test has no foreign-key exception.
- [ ] Deleting an Album still deletes its Release discovery row.
- [ ] 09/08 is resolved.
