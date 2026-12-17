# 21: Investigate generated cache table rebuilds

**Type:** investigation

**Status:** resolved

After updating the migration snapshot from a database upgraded through
migration 008, MikroORM's schema diff still proposes rebuilding
`catalog_releases` and `cached_artwork`, including foreign-key and index
changes. Investigate the metadata and snapshot differences and ensure future
generated migrations preserve existing release associations and artwork.
Related format constraints are tracked separately in issue 12.

## Answer

- The entity metadata now matches the existing catalog-release and artwork
  foreign keys, including their update-cascade rules.
- Catalog boolean defaults now match SQLite's stored `1`/`0` defaults.
- The artwork relation no longer requests an extra index already covered by
  the `(album_id, source)` primary key.
- A regression test upgrades an isolated database through migration 008,
  updates its copied snapshot, seeds a release and artwork, and verifies a
  generated migration leaves both tables and their data untouched.
