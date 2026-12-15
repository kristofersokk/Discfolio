# 12: Preserve format constraints in generated migrations

**Status:** resolved

The Library, Wishlist and named-edition migrations define SQLite checks for
format arrays, but the entity metadata does not describe those checks. A schema
update dump proposes rebuilding these tables without them. Investigate how to
represent and preserve the constraints in generated migrations, including
existing databases, and test that later schema changes do not discard them.

## Answer

- The migration generator now carries the existing format-array checks into
  generated table rebuilds in both migration directions.
- A regression test creates a migrated database with saved formats, generates
  and applies a schema-change migration, verifies the values survive, and
  confirms invalid format data remains rejected.
