# 21: Investigate generated cache table rebuilds

**Type:** investigation

**Status:** needs-triage

After updating the migration snapshot from a database upgraded through
migration 008, MikroORM's schema diff still proposes rebuilding
`catalog_releases` and `cached_artwork`, including foreign-key and index
changes. Investigate the metadata and snapshot differences and ensure future
generated migrations preserve existing release associations and artwork.
Related format constraints are tracked separately in issue 12.
