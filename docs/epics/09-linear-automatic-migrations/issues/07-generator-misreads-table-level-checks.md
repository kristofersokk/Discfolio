# 07: Migration generator misreads table-level CHECK constraints

**Type:** follow-up

Found while squashing the migrations (02). MikroORM's SQLite introspection
glues unnamed table-level `CHECK` clauses onto the last column. For `copies`
it reads `format in ('vinyl', 'cd', 'digital', 'cassette')` as an enum on
`date_added`. `npm run db:migration:up` then writes that reading into the local
schema snapshot, and the next `npm run db:migration:create` proposes a
needless rebuild of `copies`. The snapshot from before the squash had the same
reading, so this is not new.

Today a snapshot regenerated from the entities avoids it, and the
generator's `TABLE_CHECKS` keeps checks through table rebuilds.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide whether to name the checks (`constraint … check (…)`) in the
      baseline and declare them on the entities, which MikroORM reads
      correctly, and drop `TABLE_CHECKS`; or document how to regenerate the
      snapshot.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/01](../../24-catalog-and-edition-correctness/issues/01-name-the-table-checks-on-the-entities.md), which resolves this issue.
