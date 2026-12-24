# 08: Release discovery entity omits its foreign key

**Type:** follow-up

Found while squashing the migrations (02). `release_discovery.album_id`
references `saved_albums.id` with `on update cascade on delete cascade`, but
`ReleaseDiscoveryEntity` maps `albumId` as a plain primary key. The schema the
entities describe therefore has no such foreign key, and
`tests/baseline-migration.test.ts` adds it to the expected schema as a named
exception.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide whether the entity should map the Album relation, so the
      exception can go, or whether the foreign key should leave the baseline.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/02](../../24-catalog-and-edition-correctness/issues/02-map-the-release-discovery-album-relation.md), which resolves this issue.
